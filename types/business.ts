import { resolveCategory, type CategoryGroupId } from "../lib/categoriesCatalog";

export type Business = {
  id?: string;
  slug?: string;
  name: string;
  category?: string;
  categoryId?: string;
  categoryName?: string;
  categoryGroupId?: CategoryGroupId;
  description?: string;
  shortDescription?: string;
  specialty?: string;
  promocionesActivas?: string;
  colonia?: string;
  neighborhood?: string;
  address?: string;
  hours?: string;
  horarios?: {
    lunes?: { abierto: boolean; desde: string; hasta: string };
    martes?: { abierto: boolean; desde: string; hasta: string };
    miercoles?: { abierto: boolean; desde: string; hasta: string };
    jueves?: { abierto: boolean; desde: string; hasta: string };
    viernes?: { abierto: boolean; desde: string; hasta: string };
    sabado?: { abierto: boolean; desde: string; hasta: string };
    domingo?: { abierto: boolean; desde: string; hasta: string };
  };
  phone?: string;
  WhatsApp?: string;
  Facebook?: string;
  facebookPublicVerified?: boolean;
  price?: string;
  rating?: number;
  reviewCount?: number;
  ownerId?: string;
  ownerEmail?: string;
  plan?: "free" | "featured" | "sponsor" | string;
  isOpen?: "si" | "no" | string;
  hasEnvio?: boolean;
  envioCost?: "free" | "paid" | "varies" | string;
  envioInfo?: string;
  location?: { lat: number; lng: number } | null;
  logoUrl?: string | null;
  logoPublicId?: string | null;
  coverUrl?: string | null;
  coverPublicId?: string | null;
  image1?: string | null;
  image2?: string | null;
  image3?: string | null;
  images?: { url?: string | null; publicId?: string }[];
  featured?: boolean | string;
  priceRange?: string;
  // Location coordinates
  lat?: number | null;
  lng?: number | null;
  // Status field (legacy - mantener por compatibilidad)
  status?: 'draft' | 'review' | 'published' | 'rejected';
  
  // Sistema Dual-State (nuevo sistema de estados)
  businessStatus?: 'draft' | 'in_review' | 'published' | 'deleted';
  applicationStatus?: 'submitted' | 'needs_info' | 'ready_for_review' | 'approved' | 'rejected' | 'deleted';
  completionPercent?: number; // 0-100
  isPublishReady?: boolean;
  missingFields?: string[];
  adminNotes?: string;
  rejectionReason?: string;
  reviewChangesRequest?: {
    message: string;
    requestedAt?: string;
    reviewVersion: number;
    status: 'pending' | 'resolved';
  };
  reviewedAt?: string; // ISO timestamp
  publishedAt?: string; // ISO timestamp
  createdAt?: string; // ISO timestamp
  updatedAt?: string; // ISO timestamp
  submittedForReviewAt?: string; // ISO timestamp - cuando se envió a revisión
  submittedForReviewBy?: string; // userId - quien envió a revisión
  lastReviewRequestedAt?: string; // ISO timestamp - última solicitud de revisión
  deletedAt?: string; // ISO timestamp - cuando se eliminó
  deletedBy?: string; // userId - quien eliminó
  
  // Admin Operations (gestión de duplicados y archivado)
  adminStatus?: 'active' | 'archived' | 'deleted'; // Estado administrativo
  visibility?: 'published' | 'hidden'; // Visibilidad en directorio
  duplicateOf?: string; // businessId del negocio canonical si es duplicado
  archivedAt?: string; // ISO timestamp - cuando se archivó
  archivedBy?: string; // userId admin - quien archivó
  archiveReason?: string; // Motivo del archivado
  
  // Payment fields
  isActive?: boolean;
  paymentStatus?: 'active' | 'pending' | 'overdue' | 'canceled';
  planPaymentMethod?: 'transfer' | 'stripe' | 'cash';
  nextPaymentDate?: string;
  lastPaymentDate?: string;
  disabledReason?: string;
  stripeSubscriptionId?: string;
  stripeCustomerId?: string;
  stripeSessionId?: string;
  stripeSubscriptionStatus?: string;
  planUpdatedAt?: string;
  previousPlan?: string; // Plan anterior antes de degradar a free
  downgradedAt?: string; // Fecha de degradación
  paymentHistory?: PaymentRecord[];
};

export interface PaymentRecord {
  id: string;
  amount: number;
  date: string;
  plan: string;
  status: 'success' | 'failed' | 'refunded';
  stripeInvoiceId?: string;
  stripePaymentIntentId?: string;
}

export interface Review {
  id?: string;
  businessId: string;
  name: string;
  text: string;
  rating: number;
  created: string;
  userId: string;
}

export interface BusinessPreview {
  id: string;
  slug?: string;
  name: string;
  createdAt?: string;
  category: string;
  categoryId?: string;
  categoryName?: string;
  categoryGroupId?: CategoryGroupId;
  colonia: string;
  rating?: number | null;
  isOpen: "si" | "no";
  address: string;
  phone?: string;
  WhatsApp?: string;
  hours?: string;
  horarios?: Business["horarios"];
  hasEnvio?: boolean;
  featured?: boolean | string;
  plan?: string;
  priceRange?: string;
  description?: string;
  shortDescription?: string;
  specialty?: string;
  promocionesActivas?: string;
  image1?: string | null;
  image2?: string | null;
  image3?: string | null;
  logoUrl?: string | null;
  facebookPublicVerified?: boolean;
  coverUrl?: string | null;
  images?: { url: string }[];
  location?: { lat: number; lng: number } | null;
}

export type PublicBusiness = Omit<BusinessPreview, 'rating'> &
  Pick<Business, 'Facebook' | 'price' | 'rating' | 'reviewCount' | 'envioCost' | 'envioInfo' | 'neighborhood'>;

const publicScheduleDays = {
  lunes: 'lun', martes: 'mar', miercoles: 'mie', jueves: 'jue',
  viernes: 'vie', sabado: 'sab', domingo: 'dom',
} as const;

export function pickPublicBusinessHours(value: unknown): Business['horarios'] {
  if (!value || typeof value !== 'object') return undefined;
  type Schedule = NonNullable<Business['horarios']>;
  const result: Schedule = {};

  for (const [key, entry] of Object.entries(value)) {
    if (!entry || typeof entry !== 'object') continue;
    const normalized = key.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
    const day = (Object.keys(publicScheduleDays) as Array<keyof Schedule>)
      .find((day) => day === normalized || publicScheduleDays[day] === normalized);
    if (!day || (result[day] && normalized !== day)) continue;
    result[day] = {
      abierto: entry.abierto === true,
      desde: typeof entry.desde === 'string' ? entry.desde : '',
      hasta: typeof entry.hasta === 'string' ? entry.hasta : '',
    };
  }

  return result;
}

export function pickPublicBusinessImages(value: unknown): { url: string }[] | undefined {
  if (!Array.isArray(value)) return undefined;
  return value.flatMap((image) =>
    typeof image?.url === 'string' && image.url.trim() ? [{ url: image.url }] : [],
  );
}

export const pickBusinessPreview = (biz: Business | BusinessPreview): BusinessPreview => {
  const resolved = resolveCategory(biz.categoryId || biz.categoryName || biz.category);
  const categoryName = biz.categoryName || resolved.categoryName;
  const phone = typeof biz.phone === "string" && biz.phone.trim().length ? biz.phone.trim() : undefined;
  const whatsapp = typeof biz.WhatsApp === "string" && biz.WhatsApp.trim().length ? biz.WhatsApp.trim() : undefined;
  const sanitizedHorarios = pickPublicBusinessHours(biz.horarios);
  const location = biz.location;

  return {
    id: biz.id ?? "",
    slug: biz.slug,
    name: biz.name,
    createdAt: biz.createdAt,
    category: categoryName ?? biz.category ?? "",
    categoryId: biz.categoryId ?? resolved.categoryId,
    categoryName: categoryName ?? resolved.categoryName,
    categoryGroupId: biz.categoryGroupId ?? resolved.groupId,
    colonia: biz.colonia ?? ("neighborhood" in biz ? biz.neighborhood : undefined) ?? "",
    rating: typeof biz.rating === "number" && Number.isFinite(biz.rating) ? biz.rating : null,
    isOpen: biz.isOpen === "no" ? "no" : "si",
    address: biz.address ?? "",
    description: biz.description,
    shortDescription: biz.shortDescription,
    specialty: biz.specialty,
    promocionesActivas: biz.promocionesActivas,
    hours: biz.hours,
    hasEnvio: biz.hasEnvio === true,
    featured: biz.featured === true || biz.featured === 'true' || biz.featured === 'si',
    plan: biz.plan,
    priceRange: biz.priceRange,
    image1: biz.image1,
    image2: biz.image2,
    image3: biz.image3,
    logoUrl: biz.logoUrl,
    facebookPublicVerified: biz.facebookPublicVerified === true,
    coverUrl: biz.coverUrl,
    images: pickPublicBusinessImages(biz.images),
    location: location && Number.isFinite(location.lat) && Number.isFinite(location.lng)
      ? { lat: location.lat, lng: location.lng }
      : null,
    ...(phone ? { phone } : {}),
    ...(whatsapp ? { WhatsApp: whatsapp } : {}),
    ...(sanitizedHorarios ? { horarios: sanitizedHorarios } : {}),
  };
};
