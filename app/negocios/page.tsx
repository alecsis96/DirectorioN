import type { Metadata } from 'next';

import NegociosListClient from '../../components/NegociosListClient';
import {
  getActiveHeroCampaign,
  getActiveOffersCampaigns,
  getLegacyHeroCampaignFallback,
} from '../../lib/server/campaignsData';
import type { Business, BusinessPreview } from '../../types/business';
import { pickBusinessPreview } from '../../types/business';
import { fetchBusinesses, toNumber, sortBusinessesWithSponsors } from '../../lib/server/businessData';
import { clampPublicSearchRadius, findBusinessesNear } from '../../lib/firestore/search';
import { COLONIAS_MAP, inferColoniaFromAddress, normalizeColonia } from '../../lib/helpers/colonias';
import { DEFAULT_FILTER_STATE, DEFAULT_ORDER, type Filters, type SortMode } from '../../lib/negociosFilters';
import { resolveCategory, type CategoryGroupId } from '../../lib/categoriesCatalog';

export const metadata: Metadata = {
  title: 'Negocios y promociones en Yajalon | YajaGon',
  description:
    'Explora negocios locales en Yajalon, encuentra promociones activas y contacta por WhatsApp desde una sola vista.',
  robots: {
    index: true,
    follow: true,
  },
  openGraph: {
    title: 'Negocios y promociones en Yajalon | YajaGon',
    description: 'Explora negocios locales, promociones activas y contactos por WhatsApp en Yajalon.',
    type: 'website',
  },
};

// searchParams must be resolved at request time; Firestore access below keeps
// its existing in-process cache so query navigation does not refetch per key.
export const dynamic = 'force-dynamic';

type SearchParams = {
  c?: string;
  g?: string;
  co?: string;
  o?: string;
  p?: string;
  q?: string;
  lat?: string;
  lng?: string;
  radius?: string;
};

async function buildBusinessesResult(params: SearchParams) {
  const categoryInput = typeof params.c === 'string' ? params.c : '';
  const groupParam = typeof params.g === 'string' ? params.g : '';
  const validGroupIds: CategoryGroupId[] = ['food', 'home', 'services', 'health', 'commerce', 'education', 'events', 'other'];
  const groupFromParam = validGroupIds.includes(groupParam as CategoryGroupId) ? (groupParam as CategoryGroupId) : undefined;
  const resolvedCategory = categoryInput ? resolveCategory(categoryInput) : undefined;
  const categoryId = resolvedCategory?.categoryId || '';
  const categoryName = resolvedCategory?.categoryName || categoryInput;
  const categoryGroupId = groupFromParam || resolvedCategory?.groupId;
  const coloniaRaw = typeof params.co === 'string' ? params.co : '';
  const colonia = normalizeColonia(coloniaRaw);
  const orderParam = typeof params.o === 'string' ? (params.o as SortMode) : DEFAULT_ORDER;
  const order: SortMode = ['destacado', 'rating', 'az'].includes(orderParam) ? orderParam : DEFAULT_ORDER;
  const pageParam = Number.parseInt(typeof params.p === 'string' ? params.p : '1', 10);
  const page = Number.isFinite(pageParam) && pageParam > 0 ? pageParam : 1;
  const query = typeof params.q === 'string' ? params.q.slice(0, 80) : '';
  const lat = typeof params.lat === 'string' ? Number.parseFloat(params.lat) : undefined;
  const lng = typeof params.lng === 'string' ? Number.parseFloat(params.lng) : undefined;
  const radiusParam = typeof params.radius === 'string' ? Number.parseFloat(params.radius) : undefined;
  const radius = clampPublicSearchRadius(radiusParam ?? 5);

  let allBusinesses: Business[] = [];
  let error: string | null = null;

  const hasGeoParams = Number.isFinite(lat) && Number.isFinite(lng);
  if (hasGeoParams) {
    try {
      allBusinesses = await findBusinessesNear(lat!, lng!, radius);
    } catch (geoError) {
      console.error('[home] geosearch failed', geoError);
      error = 'No pudimos filtrar por ubicación, mostrando todos los negocios.';
      const { businesses } = await fetchBusinesses(200);
      allBusinesses = businesses;
    }
  } else {
    const { businesses } = await fetchBusinesses(200);
    allBusinesses = businesses;
  }

  const labelByNorm = new Map<string, string>();
  for (const { label, normalized } of COLONIAS_MAP) {
    if (normalized && !labelByNorm.has(normalized)) {
      labelByNorm.set(normalized, label);
    }
  }
  for (const biz of allBusinesses) {
    const raw = biz.colonia || (biz as any).neighborhood || '';
    const norm = normalizeColonia(raw);
    if (norm && !labelByNorm.has(norm)) {
      labelByNorm.set(norm, raw);
    }
  }

  const colonias = Array.from(labelByNorm.values()).sort((a, b) => a.localeCompare(b, 'es'));
  const categorySet = new Set<string>();
  for (const biz of allBusinesses) {
    if (typeof biz.category === 'string' && biz.category.trim()) {
      categorySet.add(biz.category.trim());
    }
  }
  const categories = Array.from(categorySet).sort((a, b) => a.localeCompare(b, 'es'));

  const sortedBusinesses = sortBusinessesWithSponsors(allBusinesses);
  const heroCampaign =
    (await getActiveHeroCampaign(allBusinesses)) ??
    getLegacyHeroCampaignFallback(allBusinesses);
  const offersCampaigns = (await getActiveOffersCampaigns(allBusinesses)).slice(0, 8);

  const businesses: BusinessPreview[] = sortedBusinesses.map((biz) => {
    const preview = pickBusinessPreview(biz as Business);
    let resolvedColonia = normalizeColonia(preview.colonia);
    if (!resolvedColonia) {
      resolvedColonia = inferColoniaFromAddress(preview.address);
    }
    const displayColonia = resolvedColonia ? labelByNorm.get(resolvedColonia) || preview.colonia : preview.colonia;

    return {
      ...preview,
      colonia: displayColonia,
      rating: toNumber(preview.rating) ?? null,
    };
  });

  const filters: Filters = {
    category: categoryName,
    categoryId,
    categoryName,
    categoryGroupId,
    colonia,
    order,
    page,
    query,
  };

  const geoQuery = hasGeoParams
    ? {
        lat: String(lat),
        lng: String(lng),
        radius: String(radius),
      }
    : null;

  return {
    businesses,
    categories,
    colonias,
    filters,
    error,
    geoQuery,
    heroCampaign,
    offersCampaigns,
  };
}

export default async function NegociosPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const resolvedParams = (await searchParams) ?? {};
  const { businesses, categories, colonias, filters, error, geoQuery, heroCampaign, offersCampaigns } =
    await buildBusinessesResult(resolvedParams);

  return (
    <NegociosListClient
      businesses={businesses}
      categories={categories}
      colonias={colonias}
      initialFilters={filters ?? DEFAULT_FILTER_STATE}
      initialError={error}
      geoQuery={geoQuery}
      heroCampaign={heroCampaign ?? undefined}
      offersCampaigns={offersCampaigns}
    />
  );
}
