

// components/BusinessDetailView.tsx

'use client';

import { onAuthStateChanged } from "firebase/auth";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { ArrowLeft, Flag, MapPin, MoreVertical } from "lucide-react";
import { FaMotorcycle } from "react-icons/fa";

import dynamic from "next/dynamic";

import type { ReactImageGalleryItem } from "react-image-gallery";

import "react-image-gallery/styles/css/image-gallery.css";

import BusinessHours from "./BusinessHours";
import { usableLogoUrl } from "./BusinessLogo";
import OnDemandBusinessMap from "./OnDemandBusinessMap";
import RestaurantOrderExperience from "./RestaurantOrderExperience";
import ShareButton from "./ShareButton";
import type { Business } from "../types/business";
import { auth, db, signInWithGoogle } from "../firebaseConfig";
import { optionalPublicEnv } from "../lib/env";
import { deleteDoc, doc, onSnapshot } from "firebase/firestore";
import { waLink, mapsLink, normalizeDigits } from "../lib/helpers/contact";
import { trackPageView, trackBusinessInteraction, trackCTA } from "../lib/telemetry";
import { useBusinessHistory } from "../hooks/useBusinessHistory";
import { generateBusinessPlaceholder } from "../lib/placeholderGenerator";
import { getDetailViewTokens, getHeroHeight, type BusinessPlan } from "../lib/designTokens";
import { resolveCategory } from "../lib/categoriesCatalog";
import { CATEGORIES, CATEGORY_GROUPS } from "../lib/categoriesCatalog";
import { MENU_FEATURE_ENABLED } from "../lib/featureFlags";
import { getEffectivePublicVariant } from "../lib/businessPlanVisibility";
import { getVerifiedFacebookPageUrl } from "../lib/facebookPublicLink";
import { normalizeWhatsAppRecipient } from "../lib/adminApplicationContact";
import { LISTING_RETURN_KEY, LISTING_SCROLL_KEY, parseListingReturnState } from "../lib/listingReturn";
import { getBusinessStatusForSchedule } from "./BusinessHours";

import { upsertReview, reviewsQuery, ReviewSchema } from "../lib/firestore/reviews";

// Swiper for interactive image carousel
import { Swiper, SwiperSlide } from 'swiper/react';
import { Navigation, Pagination, Autoplay } from 'swiper/modules';
import 'swiper/css';
import 'swiper/css/navigation';
import 'swiper/css/pagination';



// Carga dinamica para evitar problemas de SSR con react-image-gallery

const _ImageGallery = dynamic(() => import("react-image-gallery"), {

  ssr: false

}) as React.ComponentType<any>;

const ReportBusinessModal = dynamic(() => import("./ReportBusinessModal"), {
  ssr: false
}) as React.ComponentType<any>;



type ReviewDoc = {

  id: string;

  name: string;

  text: string;

  rating: number;

  userId: string;

  created?: any;

  updated?: any;

};

const readSaveDataPreference = () => {
  if (typeof navigator === "undefined") return false;
  const connection =
    (navigator as any).connection ||
    (navigator as any).mozConnection ||
    (navigator as any).webkitConnection;
  return Boolean(connection?.saveData);
};

interface Props {

  business: Business;
  directoryPage?: boolean;
  onGalleryStateChange?: (isOpen: boolean) => void;

}



export default function BusinessDetailView({ business, onGalleryStateChange, directoryPage = false }: Props) {
  const router = useRouter();
  const businessId = typeof business.id === "string" ? business.id : undefined;

  // Guardar en historial
  useBusinessHistory(business);

  // ---------- Galeria ----------
  // Collect all available images for carousel
  const allGalleryImages = useMemo<string[]>(() => {
    const urls: string[] = [];

    const cloud = (business as any)?.images as { url?: string | null }[] | undefined;

    if (cloud?.length) {
      urls.push(
        ...cloud
          .map((item) => (typeof item?.url === "string" ? item.url.trim() : ""))
          .filter((u) => /^https?:\/\//i.test(u))
      );
    }

    [business.image1, business.image2, business.image3, directoryPage ? business.coverUrl : undefined]
      .filter((u): u is string => typeof u === "string" && /^https?:\/\//i.test(u.trim()))
      .forEach((u) => urls.push(u.trim()));

    const unique = Array.from(new Set(urls));
    return unique.slice(0, 10);
  }, [business, directoryPage]);

  const galleryItems = useMemo<ReactImageGalleryItem[]>(() => {
    return allGalleryImages.map((url) => ({ original: url, thumbnail: url }));
  }, [allGalleryImages]);



  const _renderItem = useCallback(

    (item: ReactImageGalleryItem) => {

      const src = typeof item?.original === "string" ? item.original : "";

      const altText = business.name ? `${business.name} - imagen` : "Imagen del negocio";

      if (!src) {
        return (
          <div className="relative w-full rounded-xl bg-gray-100 aspect-[3/4] flex items-center justify-center text-gray-400">
            <span>Sin imagen</span>
          </div>
        );
      }

      return (
        <div className="relative w-full rounded-xl bg-gray-100 aspect-[3/4]">
          <Image
            src={src}
            alt={altText}
            fill
            sizes="(max-width: 768px) 100vw, 600px"
            className="object-contain"
            loading="lazy"
          />
        </div>
      );

    },

    [business.name]

  );



  // ---------- Usuario / Resenas ----------

  const [user, setUser] = useState<null | { uid: string; displayName?: string | null; email?: string | null }>(null);

  const [isOwnedBySession, setIsOwnedBySession] = useState(false);

  const [reviews, setReviews] = useState<ReviewDoc[]>([]);

  const [reviewText, setReviewText] = useState("");

  const [reviewRating, setReviewRating] = useState(5);

  const [reviewName, setReviewName] = useState("");

  const [userReviewId, setUserReviewId] = useState<string | null>(null);
  const [showFullDescription, setShowFullDescription] = useState(false);
  const [showReviewForm, setShowReviewForm] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const [saveData, setSaveData] = useState<boolean | null>(null);
  const [pageUrl, setPageUrl] = useState<string | undefined>(undefined);
  const [showReportModal, setShowReportModal] = useState(false);
  const [showGalleryModal, setShowGalleryModal] = useState(false);
  const [showAllGalleryImages, setShowAllGalleryImages] = useState(false);

  // Notificar cambios en el estado de la galería
  useEffect(() => {
    onGalleryStateChange?.(showGalleryModal);
  }, [showGalleryModal, onGalleryStateChange]);
  const [currentImageIndex, setCurrentImageIndex] = useState(0);

  const resolvedCategory = useMemo(
    () => resolveCategory(business.categoryId || business.categoryName || business.category),
    [business.categoryId, business.categoryName, business.category]
  );
  const profilePhotoUrl = useMemo(() => usableLogoUrl(business.logoUrl), [business.logoUrl]);
  const [profilePhotoFailed, setProfilePhotoFailed] = useState(false);
  const categoryFallbackIcon =
    CATEGORIES.find((category) => category.id === resolvedCategory.categoryId)?.icon
    || CATEGORY_GROUPS.find((group) => group.id === resolvedCategory.groupId)?.icon
    || CATEGORY_GROUPS.find((group) => group.id === 'other')?.icon
    || '📋';
  useEffect(() => setProfilePhotoFailed(false), [profilePhotoUrl]);
  const showOrderCart =
    MENU_FEATURE_ENABLED && resolvedCategory.groupId === "food" && Boolean(businessId);

  useEffect(() => {
    trackPageView('detail', {
      businessId,
      businessName: business.name,
      category: business.category,
    });
  }, [businessId, business.name, business.category]);



  // Ownership comes from the authenticated, server-side owner query below.
  const canManage = isOwnedBySession && !!business.id;

  const dashboardHref = business.id ? `/dashboard/${business.id}` : "/dashboard";





  useEffect(() => {

    let active = true;
    const unsub = onAuthStateChanged(auth, async (u) => {

      setUser(u as any);
      setIsOwnedBySession(false);

      if (u) {
        try {
          if (businessId) {
            const response = await fetch('/api/my-businesses', {
              cache: 'no-store',
              headers: { Authorization: `Bearer ${await u.getIdToken()}` },
            });
            if (response.ok) {
              const payload = await response.json();
              if (active && auth.currentUser?.uid === u.uid) {
                setIsOwnedBySession(
                  Array.isArray(payload.businesses) &&
                  payload.businesses.some((owned: { id?: unknown }) => owned.id === businessId),
                );
              }
            }
          }
        } catch {
          setIsOwnedBySession(false);
        }
      }

    });

    return () => { active = false; unsub(); };

  }, [businessId]);

  useEffect(() => {

    if (typeof window === "undefined") return;
    setPageUrl(window.location.href);
  }, []);

  useEffect(() => {
    if (typeof navigator === "undefined") return;

    const connection =

      (navigator as any).connection ||

      (navigator as any).mozConnection ||

      (navigator as any).webkitConnection;

    const updatePreference = () => setSaveData(readSaveDataPreference());

    updatePreference();

    if (connection?.addEventListener) {

      connection.addEventListener("change", updatePreference);

      return () => connection.removeEventListener("change", updatePreference);

    }

  }, []);



  useEffect(() => {

    if (user?.displayName) setReviewName(user.displayName);

    else if (user?.email) setReviewName(user.email.split("@")[0] || "");

    else setReviewName("");

  }, [user]);



  useEffect(() => {

    if (!business?.id) return;

    const q = reviewsQuery(db, business.id);

    const unsub = onSnapshot(q, (snap) => {

      const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })) as ReviewDoc[];

      setReviews(list);

      if (user?.uid) {

        const own = list.find((r) => r.userId === user.uid);

        setUserReviewId(own?.id ?? null);

      } else {

        setUserReviewId(null);

      }

    });

    return () => unsub();

  }, [business?.id, user?.uid]);



  async function handleSignIn() {

    setErrorMsg("");
    try {
      await signInWithGoogle();
    } catch {
      setErrorMsg("No se pudo iniciar sesión con Google. Intenta de nuevo.");
    }

  }



  // Estrellas clicables

  const Stars = ({ value, onChange }: { value: number; onChange: (n: number) => void }) => (
    <div className="flex items-center gap-1" role="radiogroup" aria-label="Calificacion">
      {Array.from({ length: 5 }).map((_, i) => {
        const n = i + 1;
        const active = n <= value;
        return (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={`Calificacion ${n}`}
            onClick={() => onChange(n)}
            className="text-current"
            title={`${n} estrellas`}
          >
            <StarIcon className={`w-4 h-4 ${active ? "text-yellow-500" : "text-gray-300"}`} />
          </button>
        );
      })}
    </div>
  );



  // Sanitiza texto (quita links)

  const cleanText = (s: string) => s.replace(/https?:\/\/\S+/gi, "").replace(/www\.\S+/gi, "").trim();



  async function handleSubmit(e: React.FormEvent) {

    e.preventDefault();

    setErrorMsg("");



    if (!business?.id) return setErrorMsg("Negocio no valido.");

    if (!user) return setErrorMsg("Debes iniciar sesion para dejar una resena.");

    if (isOwnedBySession) return setErrorMsg("No puedes dejar resena en tu propio negocio.");



    const text = cleanText(reviewText);

    const payload = {

      name: (reviewName || "").trim(),

      text,

      rating: reviewRating,

    };



    const parsed = ReviewSchema.safeParse(payload);

    if (!parsed.success) {

      const msg = parsed.error.issues[0]?.message || "Datos invalidos.";

      return setErrorMsg(msg);

    }



    setBusy(true);

    try {

      await upsertReview(db, business.id!, user.uid, parsed.data);

      setReviewText("");

      setErrorMsg("");

      trackBusinessInteraction(
        'review_submitted',
        businessId || '',
        business.name,
        business.category,
        { rating: parsed.data.rating }
      );

    } catch (err) {

      console.error(err);

      setErrorMsg("Hubo un problema al guardar tu resena.");

    } finally {

      setBusy(false);

    }

  }



  async function handleDeleteMyReview() {

    if (!business?.id || !user) return;

    setBusy(true);

    try {

      // si usas la estructura nueva (doc id = uid)

      await deleteDoc(doc(db, "businesses", business.id, "reviews", user.uid));

      setUserReviewId(null);

      setReviewText("");

    } catch (err) {

      console.error(err);

      setErrorMsg("No pudimos eliminar tu resena.");

    } finally {

      setBusy(false);

    }

  }



  // -------- Contacto / Mapas ----------

  const tel = normalizeDigits(business.phone);
  const callHref = tel ? `tel:${tel}` : "";
  const whatsappHref = waLink(normalizeWhatsAppRecipient(business.WhatsApp));
  const facebookHref = getVerifiedFacebookPageUrl(business.Facebook, business.facebookPublicVerified) || "";
  const scheduleStatus = getBusinessStatusForSchedule(business.hours, business.horarios);
  const hasReliableScheduleStatus = Boolean(scheduleStatus.closesAt || scheduleStatus.opensAt);
  const lat =
    typeof business.location?.lat === "number"
      ? business.location.lat
      : typeof (business as any).lat === "number"
      ? (business as any).lat
      : null;
  const lng =
    typeof business.location?.lng === "number"
      ? business.location.lng
      : typeof (business as any).lng === "number"
      ? (business as any).lng
      : null;

  const hasCoordinates = Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat!) <= 90 && Math.abs(lng!) <= 180;
  const normalizedAddress = typeof business.address === 'string' ? business.address.trim() : '';
  const trustedAddress = normalizedAddress.length >= 8
    && normalizedAddress.toLowerCase() !== business.name.trim().toLowerCase()
    && (/[0-9]/.test(normalizedAddress) || /\b(calle|avenida|av\.?|carretera|privada|prolongaci[oó]n|esquina|km)\b/i.test(normalizedAddress));
  const mapHref = hasCoordinates || trustedAddress ? mapsLink(hasCoordinates ? lat : null, hasCoordinates ? lng : null, trustedAddress ? business.address : undefined) : "#";
  const hasMapLink = Boolean(mapHref && mapHref !== "#");

  const googleKey = optionalPublicEnv("NEXT_PUBLIC_GOOGLE_MAPS_KEY");
  const dataSaverEnabled = saveData === true;
  const canOfferInteractiveMap = Boolean(googleKey && !dataSaverEnabled && lat != null && lng != null);
  const hasGallery = galleryItems.length > 0;

  // Helper para tracking de eventos en esta vista
  const trackDetailCTA = useCallback(
    (type: 'call' | 'whatsapp' | 'maps' | 'facebook') => {
      trackCTA(type, businessId || '', business.name);
    },
    [businessId, business.name]
  );

  const trackDetailInteraction = useCallback(
    (event: string) => {
      trackBusinessInteraction(
        event as any,
        businessId || '',
        business.name,
        business.category
      );
    },
    [businessId, business.name, business.category]
  );

  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    console.info("detail_render", {
      id: business.id,
      saveData: dataSaverEnabled,
      hasGallery: !dataSaverEnabled && hasGallery,
      hasMap: canOfferInteractiveMap,
    });
  }, [business.id, dataSaverEnabled, hasGallery, canOfferInteractiveMap]);


  // -------- JSON-LD (SEO Local) ----------

  const ldLocalBusiness = useMemo(() => {

    const images = galleryItems.map((i) => i.original).slice(0, 3);
    const ratingNumber = Number(business.rating || 0);
    const sameAsLinks = facebookHref ? [facebookHref] : undefined;

    return {
      "@context": "https://schema.org",
      "@type": "LocalBusiness",
      name: business.name,
      address: business.address,
      telephone: tel || undefined,
      image: images.length ? images : undefined,
      sameAs: sameAsLinks,
      priceRange: business.price || "MXN",
      url: pageUrl,
      aggregateRating:
        ratingNumber > 0
          ? {
            "@type": "AggregateRating",
            ratingValue: ratingNumber.toFixed(1),
            reviewCount: Math.max(1, reviews.length || 0),
          }
          : undefined,
    };
  }, [business, facebookHref, galleryItems, reviews.length, tel, pageUrl]);

  // -------- Sistema de Temas por Plan ----------
  const plan = getEffectivePublicVariant({
    plan: (business as any).plan as BusinessPlan | undefined,
    featured: business.featured,
  }) as BusinessPlan;
  const detailTokens = getDetailViewTokens(plan);

  const theme = {
    sponsor: {
    wrapper: 'bg-white border-t-4 border-purple-500',
      headerGradient: 'bg-gradient-to-r from-purple-500 to-cyan-500',
      badge: 'bg-blue-100 text-purple-800 border-purple-200',
      buttonPrimary: 'bg-gradient-to-r from-purple-600 to-cyan-600 hover:from-purple-700 hover:to-cyan-700 text-white shadow-purple-200',
      iconColor: 'text-purple-600',
      heroHeight: getHeroHeight('sponsor'),
      priceBadge: 'bg-blue-100 text-purple-800 border border-purple-300'
    },
    featured: {
      wrapper: 'bg-white border-t-4 border-blue-500',
      headerGradient: 'bg-gradient-to-r from-blue-500 to-cyan-500',
      badge: 'bg-blue-100 text-blue-800 border-blue-200',
      buttonPrimary: 'bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-700 hover:to-cyan-700 text-white shadow-blue-200',
      iconColor: 'text-blue-600',
      heroHeight: getHeroHeight('featured'),
      priceBadge: 'bg-blue-100 text-blue-800 border border-blue-300'
    },
    free: {
      wrapper: 'bg-white border-t border-gray-200',
      headerGradient: 'bg-gray-100',
      badge: 'bg-gray-100 text-gray-600 border-gray-200',
      buttonPrimary: 'bg-gray-800 hover:bg-gray-900 text-white',
      iconColor: 'text-gray-600',
      heroHeight: getHeroHeight('free'),
      priceBadge: 'bg-gray-100 text-gray-600 border border-gray-300'
    }
  };

  const currentTheme = theme[plan as keyof typeof theme] || theme.free;

  const description = business.description?.trim() || "";
  const descriptionSnippet = description.slice(0, 160).replace(/\s+\S*$/, "").trimEnd();
  const hasLongDescription = directoryPage && description.length > 160;
  const detailSectionClass = directoryPage
    ? "border-b border-slate-200 py-5 last:border-b-0"
    : "bg-white border border-gray-200 rounded-2xl shadow-sm p-4";

  const goBackToDirectory = () => {
    const state = parseListingReturnState(window.sessionStorage.getItem(LISTING_RETURN_KEY));
    if (state && state.businessId === businessId && Date.now() - state.savedAt < 2 * 60 * 60 * 1000) {
      window.sessionStorage.setItem(LISTING_SCROLL_KEY, state.href);
      router.push(state.href, { scroll: false });
      return;
    }
    router.push('/negocios');
  };

  return (
    <>
      {/* JSON-LD */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(ldLocalBusiness) }}
      />

      {directoryPage ? (
        <header className="relative z-20 grid min-h-14 grid-cols-[1fr_auto_1fr] items-center gap-1 bg-[#142b3e] px-2 text-white sm:px-4">
          <button type="button" onClick={goBackToDirectory} aria-label="Volver a negocios"
            className="inline-flex min-h-11 items-center justify-self-start gap-1 rounded-lg px-1 text-xs font-semibold hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white sm:gap-2 sm:text-sm">
            <ArrowLeft size={18} aria-hidden="true" /> Negocios
          </button>
          <span className="text-sm font-bold tracking-tight sm:text-base">YajaGon</span>
          <div className="flex items-center justify-self-end">
            <ShareButton business={business} source="detail" iconOnly className="detail-header-action" />
            {(!canManage || facebookHref) && (
              <details
                className="relative"
                onBlur={(event) => {
                  if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
                }}
                onKeyDown={(event) => {
                  if (event.key !== "Escape" || !event.currentTarget.open) return;
                  event.stopPropagation();
                  event.currentTarget.open = false;
                  event.currentTarget.querySelector("summary")?.focus();
                }}
              >
                <summary aria-label="Más opciones"
                  className="flex h-11 w-11 cursor-pointer list-none items-center justify-center rounded-lg hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white [&::-webkit-details-marker]:hidden">
                  <MoreVertical size={20} aria-hidden="true" />
                </summary>
                <div className="absolute right-0 top-full mt-1 min-w-max rounded-xl border border-slate-200 bg-white p-1 text-sm font-medium text-slate-800 shadow-lg">
                  {facebookHref && (
                    <a href={facebookHref} target="_blank" rel="noopener noreferrer" onClick={() => trackDetailCTA('facebook')}
                      className="dir-focusable flex min-h-11 items-center gap-2 rounded-lg px-3 hover:bg-slate-100">
                      <FacebookIcon className="h-4 w-4" /> Abrir Facebook
                    </a>
                  )}
                  {!canManage && (
                    <button type="button" onClick={(event) => {
                      const menu = event.currentTarget.closest("details");
                      if (menu) menu.open = false;
                      setShowReportModal(true);
                    }} className="dir-focusable flex min-h-11 w-full items-center gap-2 rounded-lg px-3 hover:bg-slate-100">
                      <Flag size={16} aria-hidden="true" /> Reportar un problema
                    </button>
                  )}
                </div>
              </details>
            )}
          </div>
        </header>
      ) : (
        <div className="mx-auto flex max-w-5xl px-4 pt-3">
          <button type="button" onClick={goBackToDirectory} className="inline-flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm font-semibold text-slate-700 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-700" aria-label="Volver a negocios">
            <span aria-hidden="true">←</span> Volver a negocios
          </button>
        </div>
      )}

      {/* FULL BLEED IMAGE HEADER - Edge-to-edge for sponsor and featured plans */}
      {!directoryPage && (plan === 'sponsor' || plan === 'featured') && (
        <div className={`relative w-full ${
          plan === 'sponsor' && allGalleryImages.length > 1 
            ? 'aspect-square md:h-96' 
            : currentTheme.heroHeight
        } bg-gray-200 rounded-t-2xl overflow-hidden`}>
          {/* Botón de zoom - Solo para plan Sponsor */}
          {plan === 'sponsor' && allGalleryImages.length > 0 && (
            <button
              onClick={() => {
                setCurrentImageIndex(0);
                setShowGalleryModal(true);
              }}
              className="absolute bottom-4 right-4 z-20 p-2.5 bg-black/50 hover:bg-black/70 backdrop-blur-sm text-white rounded-full transition-all shadow-lg"
              aria-label="Ver galería en pantalla completa"
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0zM10 7v3m0 0v3m0-3h3m-3 0H7" />
              </svg>
            </button>
          )}
          {/* Plan Featured: Solo muestra la portada/cover como imagen estática */}
          {plan === 'featured' ? (
            <>
              <img
                src={
                  business.coverUrl ||
                  generateBusinessPlaceholder(business.name, business.category)
                }
                alt={`Portada de ${business.name}`}
                className="w-full h-full object-cover"
              />
              
              {/* Overlay: Gradiente sutil para Featured */}
              <div className="absolute inset-0 bg-gradient-to-t from-black/40 to-transparent pointer-events-none" />
            </>
          ) : (
            /* Plan Sponsor: Interactive Image Carousel - Show if multiple images exist */
            allGalleryImages.length > 1 ? (
              <Swiper
                modules={[Navigation, Pagination, Autoplay]}
                navigation
                pagination={{ clickable: true }}
                autoplay={{ delay: 5000, disableOnInteraction: true }}
                loop={allGalleryImages.length > 2}
                className="h-full w-full [&_.swiper-button-next]:hidden [&_.swiper-button-prev]:hidden md:[&_.swiper-button-next]:flex md:[&_.swiper-button-prev]:flex"
              >
                {allGalleryImages.map((imageUrl, index) => (
                  <SwiperSlide key={index}>
                    <div className="relative w-full h-full overflow-hidden">
                      {/* Background Layer - Blurred image fills entire container */}
                      <img
                        src={imageUrl}
                        alt=""
                        aria-hidden="true"
                        className="absolute inset-0 w-full h-full object-cover blur-2xl scale-110 z-0"
                      />
                      
                      {/* Foreground Layer - Sharp image centered and contained */}
                      <img
                        src={imageUrl}
                        alt={`${business.name} - imagen ${index + 1}`}
                        className="relative z-10 h-full w-auto mx-auto object-contain"
                      />
                    </div>
                  </SwiperSlide>
                ))}
              </Swiper>
            ) : (
              /* Static banner for sponsor without multiple images */
              <>
                <img
                  src={
                    business.coverUrl ||
                    generateBusinessPlaceholder(business.name, business.category)
                  }
                  alt={`Portada de ${business.name}`}
                  className="w-full h-full object-cover"
                />
                
                {/* Overlay: Gradiente para Sponsor */}
                <div className="absolute inset-0 bg-gradient-to-t from-black/50 to-transparent pointer-events-none" />
              </>
            )
          )}
        </div>
      )}

      {/* CONTENT SECTION - Padded business info */}
      <div className={directoryPage ? "space-y-4 px-4 pb-5 pt-4 sm:px-6 sm:pt-5" : "space-y-6 px-4 py-6"}>
        {/* HEADER CONTENT - Información Principal */}
        <section className={directoryPage
          ? "relative rounded-2xl border border-slate-200/80 bg-white shadow-sm"
          : `relative overflow-hidden rounded-2xl ${currentTheme.wrapper} ${plan === 'free' ? 'shadow-sm' : 'shadow-xl'}`}>
        {/* Efecto de brillo para premium */}
        {(plan === 'sponsor' || plan === 'featured') && (
          <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white to-transparent opacity-10 pointer-events-none" />
        )}

        <div className={directoryPage ? "relative z-10 p-4 sm:p-5" : "relative z-10 px-4 py-5"}>
          {/* NUEVO HEADER MEJORADO */}
          <div className="mb-3 flex min-w-0 items-start gap-3">
            <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
              {profilePhotoUrl && !profilePhotoFailed ? (
                <img
                  src={profilePhotoUrl}
                  alt=""
                  aria-hidden="true"
                  data-business-profile-photo="true"
                  className="h-full w-full object-cover"
                  onError={() => setProfilePhotoFailed(true)}
                />
              ) : (
                <div
                  role="img"
                  aria-label={`Imagen de categoría: ${resolvedCategory.categoryName}`}
                  data-category-fallback="true"
                  className="flex h-full w-full items-center justify-center text-2xl"
                >
                  <span aria-hidden="true">{categoryFallbackIcon}</span>
                </div>
              )}
            </div>

            <div className="min-w-0 flex-1">
              <p className="mb-0.5 text-xs font-medium text-slate-500">{business.category || resolvedCategory.categoryName}</p>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <h1 className="dir-brand-text break-words text-[clamp(1.3rem,5.4vw,1.875rem)] font-bold leading-tight tracking-tight text-gray-900">{business.name}</h1>
                {plan !== 'free' && detailTokens.badgeText && (
                  <span className={detailTokens.badgeStyle}>{detailTokens.badgeText}</span>
                )}
              </div>
              {business.colonia ? <p className="mt-1 text-sm text-slate-600">{business.colonia}</p> : null}
              {(business as any).priceRange ? (
                <p className={`mt-1 text-xs font-medium ${currentTheme.priceBadge}`}>💰 {(business as any).priceRange}</p>
              ) : null}
            </div>
          </div>

          {(hasReliableScheduleStatus || business.hasEnvio) ? (
            <div data-detail-practical-info="true" className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
              {hasReliableScheduleStatus ? (
                <span
                  data-detail-hours-status="true"
                  className={`inline-flex items-center gap-1.5 font-medium ${scheduleStatus.isOpen ? 'text-green-700' : 'text-slate-600'}`}
                >
                  <span className={`h-2 w-2 rounded-full ${scheduleStatus.isOpen ? 'bg-green-600' : 'bg-slate-400'}`} aria-hidden="true" />
                  {scheduleStatus.isOpen
                    ? `Abierto hasta las ${scheduleStatus.closesAt}`
                    : scheduleStatus.opensAt ? `Cerrado · abre ${scheduleStatus.opensAt}` : 'Cerrado'}
                </span>
              ) : null}
              {business.hasEnvio ? (
                <span data-detail-delivery="true" className="inline-flex items-center gap-1.5 text-slate-700">
                  <FaMotorcycle className="h-4 w-4 text-slate-600" aria-hidden="true" />
                  Con envío
                </span>
              ) : null}
            </div>
          ) : null}

          {/* Rating y reseñas */}
          {Number(business.rating ?? 0) > 0 && (
            <div className="flex items-center gap-3 py-3 border-y border-gray-100 mb-4">
              <div className="flex items-center gap-1">
                {Array.from({ length: 5 }).map((_, i) => (
                  <StarIcon
                    key={i}
                    className={`w-5 h-5 ${
                      i < Math.round(Number(business.rating ?? 0))
                        ? 'text-yellow-500'
                        : 'text-gray-300'
                    }`}
                  />
                ))}
              </div>
              <div className="text-sm">
                <span className="font-bold text-gray-900">{Number(business.rating ?? 0).toFixed(1)}</span>
                {(business as any).reviewCount > 0 && (
                  <span className="text-gray-600 ml-1">
                    ({(business as any).reviewCount} {(business as any).reviewCount === 1 ? 'reseña' : 'reseñas'})
                  </span>
                )}
              </div>
            </div>
          )}

          {/* WhatsApp destacado; llamada y acciones secundarias en una sola fila. */}
          <div className={directoryPage ? "flex flex-col gap-2" : "mb-3 flex flex-col gap-2"}>
            {whatsappHref && whatsappHref !== '#' && (
              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#0f6b60] px-4 py-3 font-semibold text-white transition-colors hover:bg-[#0c564e] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-800 focus-visible:ring-offset-2"
                aria-label={`Enviar mensaje por WhatsApp a ${business.name}`}
                onClick={() => trackDetailCTA('whatsapp')}
              >
                <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
                </svg>
                Escribir por WhatsApp
              </a>
            )}
            
            <div data-detail-actions-row="true" className={directoryPage ? "flex gap-2" : "flex flex-wrap items-center gap-1 sm:gap-2"}>
              {callHref ? (
                <a
                  href={callHref}
                  className={directoryPage
                    ? "dir-secondary-action dir-focusable inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-lg px-2 text-sm font-semibold"
                    : "inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-2.5 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-700 sm:px-3"}
                  aria-label={`Llamar a ${business.name}`}
                  onClick={() => trackDetailCTA('call')}
                >
                  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
                  </svg>
                  Llamar
                </a>
              ) : null}
              {directoryPage && hasMapLink ? (
                <a href={mapHref} target="_blank" rel="noopener noreferrer" onClick={() => trackDetailCTA('maps')}
                  className="dir-secondary-action dir-focusable flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-lg px-2 text-sm font-semibold">
                  <MapPin size={18} aria-hidden="true" /> Cómo llegar
                </a>
              ) : null}
              {!directoryPage && (
                <>
                  <ShareButton business={business} source="detail" iconOnly className="h-11 w-11 shrink-0 rounded-lg px-0" />
                  {facebookHref ? (
                    <a
                      href={facebookHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-gray-200 bg-white text-slate-500 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-700"
                      aria-label={`Abrir Facebook de ${business.name}`}
                      title="Facebook verificado"
                      onClick={() => trackDetailCTA('facebook')}
                    >
                      <FacebookIcon className="h-4 w-4" />
                    </a>
                  ) : null}
                  {!canManage ? (
                    <button
                      type="button"
                      onClick={() => setShowReportModal(true)}
                      className="ml-auto inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-700"
                      aria-label={`Reportar problema con ${business.name}`}
                      title="Reportar problema"
                    >
                      <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M3 21v-4m0 0V5a2 2 0 012-2h6.5l1 1H21l-3 6 3 6h-8.5l-1-1H5a2 2 0 00-2-2zm9-13.5V9" />
                      </svg>
                    </button>
                  ) : null}
                </>
              )}
            </div>
          </div>

          {/* CTA Secundario - Plan Premium */}
          {detailTokens.showSecondaryCTA && detailTokens.secondaryCTAText && (
            <div className={`${detailTokens.secondaryCTAStyle} mb-3 text-center`}>
              {detailTokens.secondaryCTAText}
            </div>
          )}

          {/* Botón Gestionar (solo si es dueño) - Menos prominente */}
          {canManage && (
            <div className="relative">
              <a
                href={dashboardHref}
                className="flex items-center justify-center gap-2 py-2 px-4 rounded-lg border-2 border-gray-300 text-gray-700 hover:bg-gray-50 font-medium text-sm transition-all"
                aria-label="Gestionar negocio"
                onClick={() => trackDetailInteraction('dashboard_viewed')}
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
                Gestionar negocio
              </a>
            </div>
          )}

          {/* CHIPS DE NAVEGACIÓN RÁPIDA */}
          {!directoryPage && (
            <div className="flex gap-2 pb-2 mt-5 border-t border-gray-100 pt-4 -mx-4 px-4 overflow-x-auto scrollbar-hide">
              <button
                onClick={() => document.getElementById('descripcion-section')?.scrollIntoView({ behavior: 'smooth' })}
                className="flex-shrink-0 flex items-center gap-1.5 px-3 py-2 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-700 text-sm font-medium transition-colors"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h7" />
                </svg>
                Descripción
              </button>
              {showOrderCart && (
                <button
                  onClick={() => document.getElementById('pedido-section')?.scrollIntoView({ behavior: 'smooth' })}
                  className="flex-shrink-0 flex items-center gap-1.5 px-3 py-2 rounded-full bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-sm font-medium transition-colors"
                >
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 3h2l.4 2m0 0L7 13h10l2-8H5.4m0 0L4.2 9M7 16a1 1 0 100 2 1 1 0 000-2zm10 0a1 1 0 100 2 1 1 0 000-2z" />
                  </svg>
                  Pedidos
                </button>
              )}
              {/* Chip de navegación a la ubicación, incluso si el mapa interactivo no está disponible */}
              {hasMapLink && (
                <button
                  onClick={() => document.getElementById('como-llegar-section')?.scrollIntoView({ behavior: 'smooth' })}
                  className="flex-shrink-0 flex items-center gap-1.5 px-3 py-2 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-700 text-sm font-medium transition-colors"
                >
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7" />
                  </svg>
                  Cómo llegar
                </button>
              )}
              {/* Chip Galería - Visible si el negocio tiene fotos */}
              {allGalleryImages.length > 0 && !dataSaverEnabled && (
                <button
                  onClick={() => document.getElementById('galeria-section')?.scrollIntoView({ behavior: 'smooth' })}
                  className="flex-shrink-0 flex items-center gap-1.5 px-3 py-2 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-700 text-sm font-medium transition-colors"
                >
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                  </svg>
                  Galería
                </button>
              )}
              {/* Chip Reseñas - solo si hay reseñas o el usuario puede dejar una */}
              {(reviews.length > 0 || user) && (
                <button
                  onClick={() => document.getElementById('resenas-section')?.scrollIntoView({ behavior: 'smooth' })}
                  className="flex-shrink-0 flex items-center gap-1.5 px-3 py-2 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-700 text-sm font-medium transition-colors"
                >
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z" />
                  </svg>
                  Reseñas
                </button>
              )}
            </div>
          )}

          {!directoryPage && (
            <div id="como-llegar-section" className="mt-6 scroll-mt-24 space-y-3 border-t border-gray-100 pt-4 text-sm text-gray-700">
              {business.address && (
                <div className="flex items-start gap-2">
                  <svg className="w-5 h-5 text-gray-400 flex-shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                  </svg>
                  <div>
                    <p className="font-semibold text-gray-900">Dirección</p>
                    <p className="text-gray-700">{business.address}</p>
                  </div>
                </div>
              )}

              <BusinessHours hours={business.hours} horarios={business.horarios} />

              {business.price && (
                <p>
                  <strong>Precio:</strong> {business.price}
                </p>
              )}
            </div>
          )}
        </div>

      </section>

      {directoryPage && (
        <section id="como-llegar-section" aria-label="Dirección y horario"
          className="space-y-2 rounded-xl bg-slate-100/80 p-4 text-sm leading-5 text-slate-800 sm:px-5">
          {(business.address || canOfferInteractiveMap) && (
            <div className="flex items-start gap-3">
              <MapPin size={18} aria-hidden="true" className="mt-0.5 shrink-0 text-[#0f6b60]" />
              <div className="min-w-0 flex-1">
                {business.address && <p>{business.address}</p>}
                {canOfferInteractiveMap && (
                  <OnDemandBusinessMap business={business} apiKey={googleKey} externalHref={null} inline />
                )}
              </div>
            </div>
          )}
          <BusinessHours hours={business.hours} horarios={business.horarios} compact />
          {business.price && <p className="pl-8"><strong>Precio:</strong> {business.price}</p>}
        </section>
      )}

      {/* Modal de reporte */}
      {showReportModal && businessId && (
        <ReportBusinessModal
          businessId={businessId}
          businessName={business.name}
          onClose={() => setShowReportModal(false)}
          onSuccess={() => {
            // Opcional: mostrar un toast de éxito
            setShowReportModal(false);
          }}
        />
      )}



      {showOrderCart && businessId && (
        <RestaurantOrderExperience
          businessId={businessId}
          businessName={business.name}
          businessCategory={business.category}
        />
      )}

      <div className={directoryPage ? undefined : "contents"}>
      {(!directoryPage || description) && (
        <section id="descripcion-section" className={detailSectionClass}>
          <h2 className="dir-brand-text mb-2 text-lg font-bold">{directoryPage ? "Acerca del negocio" : "Descripción"}</h2>
          <p id="business-description-text" className="whitespace-pre-line text-sm leading-relaxed text-slate-700">
            {hasLongDescription && !showFullDescription ? `${descriptionSnippet}…` : description || "Sin descripción disponible."}
          </p>
          {hasLongDescription && (
            <button type="button" aria-expanded={showFullDescription} aria-controls="business-description-text"
              onClick={() => setShowFullDescription(!showFullDescription)}
              className="dir-focusable min-h-11 rounded text-sm font-semibold text-[#0f6b60] underline underline-offset-4">
              {showFullDescription ? "Leer menos" : "Leer más"}
            </button>
          )}
        </section>
      )}

      {(!directoryPage || (allGalleryImages.length > 0 && !dataSaverEnabled)) && (
      <section id="galeria-section" className={detailSectionClass}>
        <div className={directoryPage ? "mb-2 flex items-center justify-between gap-2" : "mb-3"}>
          <h2 className="dir-brand-text text-lg font-bold">{directoryPage ? "Fotos" : "📷 Galería de Fotos"}</h2>
          {directoryPage && allGalleryImages.length > 3 && (
            <button type="button" onClick={() => {
              setCurrentImageIndex(0);
              setShowGalleryModal(true);
              trackDetailInteraction('gallery_expanded');
            }} className="dir-focusable min-h-11 rounded px-1 text-sm font-semibold text-[#0f6b60]">
              Ver todas ({allGalleryImages.length})
            </button>
          )}
        </div>
        
        {/* Plan FREE: Galería bloqueada con mensaje motivacional */}
        {!directoryPage && plan === 'free' && 'galleryBlockTitle' in detailTokens && detailTokens.showGalleryBlock ? (
          <div className="relative rounded-xl border-2 border-dashed border-gray-300 bg-gradient-to-br from-gray-50 to-gray-100 p-8 text-center overflow-hidden">
            {/* Decoración de fondo */}
            <div className="absolute inset-0 opacity-5">
              <div className="absolute top-4 left-4 w-20 h-20 bg-gray-400 rounded-full blur-xl"></div>
              <div className="absolute bottom-4 right-4 w-32 h-32 bg-gray-400 rounded-full blur-xl"></div>
            </div>
            
            <div className="relative z-10">
              {/* Icono */}
              <div className="inline-flex items-center justify-center w-16 h-16 bg-gray-200 rounded-full mb-4">
                <svg className="w-8 h-8 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                </svg>
              </div>
              
              {/* Mensaje */}
              <h3 className="text-lg font-bold text-gray-900 mb-2">
                {detailTokens.galleryBlockTitle}
              </h3>
              <p className="text-sm text-gray-600 mb-6 max-w-md mx-auto">
                {detailTokens.galleryBlockMessage}
              </p>
              
              {/* CTA */}
              <Link
                href={detailTokens.galleryBlockCTAHref || '/para-negocios'}
                className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-700 hover:to-cyan-700 text-white font-semibold rounded-xl shadow-lg hover:shadow-xl transition-all transform hover:-translate-y-0.5"
                onClick={() => trackDetailInteraction('gallery_block_cta_clicked')}
              >
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" />
                </svg>
                {detailTokens.galleryBlockCTA}
              </Link>
            </div>
          </div>
        ) : (
          /* Plan FEATURED/SPONSOR: Galería visible */
          allGalleryImages.length > 0 && !dataSaverEnabled ? (
            <>
              {!directoryPage && <div className="flex items-center justify-between mb-4">
                <span className="text-sm font-normal text-gray-500">
                  ({allGalleryImages.length} {allGalleryImages.length === 1 ? 'foto' : 'fotos'})
                </span>
              </div>}
              <div className={directoryPage
                ? "grid max-w-sm grid-cols-3 gap-2"
                : "grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4"}>
                {(directoryPage ? allGalleryImages.slice(0, 3) : showAllGalleryImages ? allGalleryImages : allGalleryImages.slice(0, 2)).map((imageUrl, index) => (
                  <button
                    key={index}
                    onClick={() => {
                      setCurrentImageIndex(index);
                      setShowGalleryModal(true);
                      trackDetailInteraction('image_viewed');
                    }}
                    aria-label={`Ampliar foto ${index + 1} de ${business.name}`}
                    className={directoryPage
                      ? "dir-focusable aspect-square w-full overflow-hidden rounded-md border border-slate-200 bg-slate-50"
                      : "group relative aspect-square cursor-pointer overflow-hidden rounded-lg bg-gray-100 transition-all hover:ring-2 hover:ring-blue-500"}
                  >
                    <img
                      src={imageUrl}
                      alt={`${business.name} - foto ${index + 1}`}
                      loading="lazy"
                      className={directoryPage
                        ? "h-full w-full object-contain"
                        : "h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"}
                    />
                    {!directoryPage && <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-colors duration-300 flex items-center justify-center">
                      <svg className="w-8 h-8 text-white opacity-0 group-hover:opacity-100 transition-opacity" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0zM10 7v3m0 0v3m0-3h3m-3 0H7" />
                      </svg>
                    </div>}
                  </button>
                ))}
              </div>
              
              {/* Botón Ver más / Ver menos */}
              {!directoryPage && allGalleryImages.length > 2 && (
                <div className="mt-4 flex justify-center">
                  <button
                    onClick={() => {
                      setShowAllGalleryImages(!showAllGalleryImages);
                      trackDetailInteraction(showAllGalleryImages ? 'gallery_collapsed' : 'gallery_expanded');
                    }}
                    className="flex items-center gap-1.5 px-4 py-2 text-sm text-gray-600 hover:text-gray-900 font-medium transition-colors"
                  >
                    {showAllGalleryImages ? (
                      <>
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M5 15l7-7 7 7" />
                        </svg>
                        Ver menos
                      </>
                    ) : (
                      <>
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                        </svg>
                        Ver {allGalleryImages.length - 2} más
                      </>
                    )}
                  </button>
                </div>
              )}
            </>
          ) : (
            /* Sin fotos: Mensaje diferenciado por plan */
            <div className="rounded-xl border border-dashed border-gray-300 bg-gray-50 p-6 text-center">
              <div className="text-4xl mb-3">📸</div>
              <p className="text-sm text-gray-600">
                {plan === 'free' 
                  ? ('galleryEmptyMessage' in detailTokens ? detailTokens.galleryEmptyMessage : 'Este negocio aún no muestra fotos.')
                  : (plan === 'featured' || plan === 'sponsor') && 'galleryEmptyMessage' in detailTokens
                    ? detailTokens.galleryEmptyMessage 
                    : 'No hay fotos disponibles aún.'}
              </p>
            </div>
          )
        )}
      </section>

      )}

      {/* Ubicación y mapa en la vista modal */}
      {!directoryPage && (
        <section id="mapa-section" className="bg-white border border-gray-200 rounded-2xl shadow-sm p-4">
          <h2 className="text-xl font-semibold text-gray-900 mb-4 flex items-center gap-2">
            🗺️ Ubicación
          </h2>
          <OnDemandBusinessMap
            business={business}
            apiKey={googleKey}
            externalHref={null}
            disabled={dataSaverEnabled}
          />
        </section>
      )}

      <section id="resenas-section" className={detailSectionClass}>
        <div className={directoryPage ? "mb-2 flex flex-wrap items-center justify-between gap-x-3" : undefined}>
          <h2 className={directoryPage ? "dir-brand-text text-lg font-bold" : "dir-brand-text mb-2 text-lg font-bold"}>Reseñas</h2>
        {directoryPage && !isOwnedBySession && (!showReviewForm || !user) && (
          <button type="button"
            className="dir-focusable inline-flex min-h-11 items-center rounded px-1 text-sm font-semibold text-[#0f6b60]"
            onClick={async () => {
              setShowReviewForm(true);
              if (!user) await handleSignIn();
            }}>
            Escribir reseña
          </button>
        )}

        </div>
        {errorMsg && <p role="alert" className="mb-3 text-sm font-semibold text-red-700">{errorMsg}</p>}
        {directoryPage && reviews.length === 0 && (
          <p className="mb-3 text-sm text-slate-600">Aún no hay reseñas.</p>
        )}

        {!directoryPage && !user && (
          <button type="button" className="rounded-lg bg-blue-600 px-4 py-2 font-semibold text-white hover:bg-blue-700"
            onClick={handleSignIn}>
            Iniciar sesión con Google para dejar una reseña
          </button>
        )}

        {user && (!directoryPage || (showReviewForm && !isOwnedBySession)) && (
          <form onSubmit={handleSubmit} className="flex flex-col gap-3 mb-6">
            <div className="flex flex-col md:flex-row gap-2 items-center">
              <input
                type="text"
                value={reviewName}
                disabled
                className="border rounded px-3 py-2 flex-1 bg-gray-100 text-gray-600"
                placeholder="Tu nombre"
                aria-readonly
              />
              <Stars value={reviewRating} onChange={setReviewRating} />
            </div>

            <textarea
              value={reviewText}
              onChange={(e) => setReviewText(e.target.value)}
              placeholder="Comparte tu experiencia"
              className="border rounded px-3 py-2 w-full h-28"
              maxLength={300}
            />

            <div className="text-xs text-gray-500">{reviewText.length}/300</div>



            <div className="flex gap-2">

              <button

                type="submit"

                className="px-4 py-2 bg-[#38761D] text-white rounded-lg font-semibold disabled:opacity-50"

                disabled={busy}

              >

                {userReviewId ? "Guardar cambios" : "Enviar reseña"}

              </button>

              {userReviewId && (

                <button

                  type="button"

                  className="px-4 py-2 bg-red-500 text-white rounded-lg font-semibold disabled:opacity-50"

                  onClick={handleDeleteMyReview}

                  disabled={busy}

                >

                  Borrar mi reseña

                </button>

              )}

              <button

                type="button"

                className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg"

                onClick={() => auth.signOut()}

              >

                Cerrar sesión

              </button>

            </div>

          </form>

        )}



        <div className="space-y-3">

          {!directoryPage && reviews.length === 0 && (

            <p className="text-sm text-gray-500">Aun no hay resenas. Se el primero en compartir tu opinion.</p>

          )}

          {reviews.map((review) => {

            const created =

              (review.created?.toDate?.() as Date | undefined) ||

              (review.created ? new Date(review.created) : undefined);

            const stars = Math.max(0, Math.min(5, Math.round(Number(review.rating) || 0)));

            return (

              <div key={review.id} className="border border-gray-200 rounded-xl p-4 bg-gray-50">

                <div className="flex items-center gap-3 mb-1">

                  <div className="w-9 h-9 rounded-full bg-green-200 flex items-center justify-center text-green-700 font-bold uppercase">

                    {review.name?.charAt(0) || "?"}

                  </div>

                  <div>

                    <p className="text-sm font-semibold text-gray-800">{review.name}</p>

                    {created && (

                      <p className="text-xs text-gray-500">{created.toLocaleDateString("es-MX")}</p>

                    )}

                  </div>

                  <span className="ml-auto text-yellow-500 flex items-center gap-1" aria-label={`Calificacion ${stars}`}>

                    {Array.from({ length: stars }).map((_, idx) => (

                      <StarIcon key={idx} className="w-4 h-4 text-yellow-500" />

                    ))}

                  </span>

                </div>

                <p className="text-sm text-gray-700 whitespace-pre-line">{review.text}</p>

                {user?.uid && review.userId === user.uid && (

                  <div className="mt-2 flex gap-2 text-xs">

                    <button

                      className="px-3 py-1 bg-yellow-400 text-white rounded"

                      onClick={() => {

                        setReviewText(review.text);

                        setReviewRating(review.rating);

                        setUserReviewId(review.id);

                      }}

                    >

                      Editar

                    </button>

                    <button

                      className="px-3 py-1 bg-red-500 text-white rounded"

                      onClick={handleDeleteMyReview}

                    >

                      Eliminar

                    </button>

                  </div>

                )}

              </div>

            );

          })}

        </div>

      </section>
      </div>
      </div>

      {/* Modal de Galería en Pantalla Completa */}
      {showGalleryModal && allGalleryImages.length > 0 && (
        <div className="fixed inset-0 z-[9999] bg-black flex items-center justify-center">
          {/* Botón cerrar */}
          <button
            onClick={() => setShowGalleryModal(false)}
            className="absolute top-4 right-4 z-10 p-2 bg-white/10 hover:bg-white/20 backdrop-blur-sm text-white rounded-full transition-all"
            aria-label="Cerrar galería"
          >
            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>

          {/* Contador de imágenes */}
          <div className="absolute top-4 left-4 z-10 px-3 py-1.5 bg-black/50 backdrop-blur-sm text-white rounded-full text-sm font-medium">
            {currentImageIndex + 1} / {allGalleryImages.length}
          </div>

          {/* Navegación anterior */}
          {allGalleryImages.length > 1 && (
            <button
              onClick={() => setCurrentImageIndex((prev) => (prev - 1 + allGalleryImages.length) % allGalleryImages.length)}
              className="absolute left-4 z-10 p-3 bg-white/10 hover:bg-white/20 backdrop-blur-sm text-white rounded-full transition-all"
              aria-label="Imagen anterior"
            >
              <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
              </svg>
            </button>
          )}

          {/* Imagen actual */}
          <div className="relative w-full h-full flex items-center justify-center p-4">
            <img
              src={allGalleryImages[currentImageIndex]}
              alt={`${business.name} - imagen ${currentImageIndex + 1}`}
              className="max-w-full max-h-full object-contain"
            />
          </div>

          {/* Navegación siguiente */}
          {allGalleryImages.length > 1 && (
            <button
              onClick={() => setCurrentImageIndex((prev) => (prev + 1) % allGalleryImages.length)}
              className="absolute right-4 z-10 p-3 bg-white/10 hover:bg-white/20 backdrop-blur-sm text-white rounded-full transition-all"
              aria-label="Imagen siguiente"
            >
              <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
              </svg>
            </button>
          )}

          {/* Miniaturas en la parte inferior */}
          {allGalleryImages.length > 1 && (
            <div className="absolute bottom-4 left-1/2 transform -translate-x-1/2 z-10 flex gap-2 overflow-x-auto max-w-[90vw] px-4 py-2 bg-black/50 backdrop-blur-sm rounded-full">
              {allGalleryImages.map((img, idx) => (
                <button
                  key={idx}
                  onClick={() => setCurrentImageIndex(idx)}
                  className={`flex-shrink-0 w-16 h-16 rounded-lg overflow-hidden border-2 transition-all ${
                    idx === currentImageIndex ? 'border-white scale-110' : 'border-transparent opacity-60 hover:opacity-100'
                  }`}
                >
                  <img src={img} alt={`Miniatura ${idx + 1}`} className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </>
  );
}

type IconProps = React.SVGProps<SVGSVGElement>;

const StarIcon = ({ className = "w-4 h-4", ...props }: IconProps) => (
  <svg
    viewBox="0 0 20 20"
    fill="currentColor"
    role="img"
    aria-hidden="true"
    className={className}
    {...props}
  >
    <path d="M10 1.5l2.4 4.9 5.4.78-3.9 3.75.92 5.32L10 13.88l-4.82 2.37.92-5.32-3.9-3.75 5.4-.78z" />
  </svg>
);

const _PhoneIcon = ({ className = "w-4 h-4", ...props }: IconProps) => (
  <svg
    viewBox="0 0 20 20"
    fill="currentColor"
    role="img"
    aria-hidden="true"
    className={className}
    {...props}
  >
    <path d="M6.5 2a1 1 0 0 0-1 1.1c.2 3.08 1.3 5.7 3.3 7.7 2 2 4.62 3.1 7.7 3.3a1 1 0 0 0 1.1-1l-.08-2.14a1 1 0 0 0-1-.96h-2.07a1 1 0 0 0-.93.66l-.42 1.14a8.44 8.44 0 0 1-3.86-3.86l1.14-.42a1 1 0 0 0 .66-.93V4.48a1 1 0 0 0-.96-1L6.5 2z" />
  </svg>
);

const _WhatsappIcon = ({ className = "w-4 h-4", ...props }: IconProps) => (
  <svg
    viewBox="0 0 20 20"
    fill="currentColor"
    role="img"
    aria-hidden="true"
    className={className}
    {...props}
  >
    <path d="M10 1.75a7.25 7.25 0 0 0-6.24 11.09L3 18.5l5.84-1.64A7.25 7.25 0 1 0 10 1.75zm0 1.5a5.75 5.75 0 1 1 0 11.5 5.7 5.7 0 0 1-2.66-.66l-.25-.14-3.05.86.84-2.95-.15-.25A5.7 5.7 0 0 1 10 3.25zm-2 2.5a.8.8 0 0 0-.76.5 3.9 3.9 0 0 0 .47 3.62 4.75 4.75 0 0 0 3 1.93.8.8 0 0 0 .79-.36l.48-.72a.4.4 0 0 0-.12-.54l-1.03-.69a.4.4 0 0 0-.53.07l-.34.36a3.6 3.6 0 0 1-1.4-1.4l.36-.34a.4.4 0 0 0 .07-.53l-.69-1.03a.4.4 0 0 0-.54-.12z" />
  </svg>
);

const _LocationIcon = ({ className = "w-4 h-4", ...props }: IconProps) => (
  <svg
    viewBox="0 0 20 20"
    fill="currentColor"
    role="img"
    aria-hidden="true"
    className={className}
    {...props}
  >
    <path d="M10 1.5c-3.3 0-6 2.7-6 6 0 4.5 5.6 10.3 5.9 10.6a.5.5 0 0 0 .8 0c.3-.3 5.9-6.1 5.9-10.6 0-3.3-2.7-6-6-6zm0 8.2a2.2 2.2 0 1 1 0-4.4 2.2 2.2 0 0 1 0 4.4z" />
  </svg>
);

const FacebookIcon = ({ className = "w-4 h-4", ...props }: IconProps) => (
  <svg
    viewBox="0 0 20 20"
    fill="currentColor"
    role="img"
    aria-hidden="true"
    className={className}
    {...props}
  >
    <path d="M11 4.5c-.9 0-1.5.5-1.5 1.4v1.1h2.4l-.3 2.3h-2.1V16H7.4V9.3H5.6V7h1.8V5.9C7.4 3.7 8.8 2.5 10.9 2.5c.7 0 1.3.08 1.9.23V4.9a6.3 6.3 0 0 0-1.8-.4z" />
  </svg>
);
