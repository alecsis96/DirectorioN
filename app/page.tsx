import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import CampaignOffersCarousel from "../components/CampaignOffersCarousel";
import HomeSearchPanel from "../components/home/HomeSearchPanel";
import { getActiveOffersCampaigns } from "../lib/server/campaignsData";
import { fetchBusinesses } from "../lib/server/businessData";
import { CATEGORIES, resolveCategory } from "../lib/categoriesCatalog";
import { Utensils, Pill, ShoppingBag, Wrench, Sparkles } from "lucide-react";

const HOME_CATEGORIES = [
  { id: "food", label: "Comida", icon: Utensils, group: true },
  { id: "farmacias", label: "Farmacias", icon: Pill },
  { id: "commerce", label: "Compras", icon: ShoppingBag, group: true },
  { id: "servicios_generales", label: "Servicios", icon: Wrench },
  { id: "estetica", label: "Belleza", icon: Sparkles },
];

export const metadata: Metadata = {
  title: "Directorio de negocios de Yajalón | YajaGon",
  description: "Encuentra negocios locales y solicita el registro gratuito de tu negocio en Yajalón.",
  robots: { index: true, follow: true },
  openGraph: {
    title: "YajaGon | Directorio de negocios de Yajalón",
    description: "Explora negocios locales o solicita un perfil gratuito en el directorio de Yajalón.",
    type: "website",
  },
};

export const dynamic = "force-dynamic";

export default async function Home() {
  const { businesses } = await fetchBusinesses(120);
  const activeOffers = (await getActiveOffersCampaigns(businesses)).slice(0, 3);
  const publishedCategories = businesses.map((business) => resolveCategory(business.categoryId || business.category)).filter((category) => category.matchType !== 'fallback');
  const publishedCategoryIds = new Set(publishedCategories.map((category) => category.categoryId));
  const publishedGroups = new Set(publishedCategories.map((category) => category.groupId));
  const categories = HOME_CATEGORIES.filter((category) => category.group ? publishedGroups.has(category.id as any) : publishedCategoryIds.has(category.id)).map((category) => {
    const source = category.group ? null : CATEGORIES.find((item) => item.id === category.id)!;
    const group = category.group ? category.id : source!.groupId;
    return { ...category, href: `/negocios?g=${group}${source ? `&c=${source.id}` : ""}` };
  });

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <section className="border-b border-slate-200 bg-white px-4 pb-8 pt-6 sm:pb-12 sm:pt-10">
        <div className="mx-auto max-w-5xl">
          <p className="text-sm font-semibold text-[#17324D]">Directorio local de Yajalón</p>
          <h1 className="mt-2 text-3xl font-bold leading-tight tracking-tight text-[#102A43] sm:text-4xl">
            ¿Qué buscas en Yajalón?
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600 sm:text-base">
            Busca un negocio o entra por categoría.
          </p>
          <HomeSearchPanel categories={categories} />
        </div>
      </section>

      {activeOffers.length > 0 ? (
        <section aria-label="Promociones activas" className="px-4 py-8 sm:py-12">
          <div className="mx-auto max-w-6xl">
            <CampaignOffersCarousel campaigns={activeOffers} className="mb-0" />
          </div>
        </section>
      ) : null}


      <section aria-labelledby="owners-heading" className="px-4 pb-10 pt-4 sm:pb-14">
        <div className="mx-auto flex max-w-6xl flex-col gap-5 rounded-2xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between sm:p-7">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-[#9A3412]">Para negocios</p>
            <h2 id="owners-heading" className="mt-1 text-xl font-bold text-[#102A43] sm:text-2xl">
              Registra tu negocio gratis
            </h2>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
              La solicitud inicial y el perfil completo pasan por revisión antes de publicarse.
            </p>
          </div>
          <Link
            href="/registro-negocio?mode=new"
            className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-lg bg-[#9A3412] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#7C2D12] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#102A43]"
          >
            Solicitar registro <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </section>

      <footer className="border-t border-slate-200 bg-white px-4 py-7">
        <nav aria-label="Enlaces del directorio" className="mx-auto flex max-w-6xl flex-wrap gap-x-6 gap-y-3 text-sm text-slate-600">
          <Link href="/negocios" className="hover:text-[#9A3412] focus-visible:underline">Explorar negocios</Link>
          <Link href="/ayuda" className="hover:text-[#9A3412] focus-visible:underline">Ayuda</Link>
        </nav>
      </footer>
    </main>
  );
}
