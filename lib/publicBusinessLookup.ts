import type { PublicBusiness } from '../types/business';

export const PUBLIC_BUSINESS_BATCH_SIZE = 20;
export const PUBLIC_BUSINESS_ID_MAX_LENGTH = 128;
export const PUBLIC_BUSINESS_QUERY_MAX_LENGTH = 80;

export type PublicBusinessSuggestion = Pick<PublicBusiness, 'id' | 'name' | 'category'>;

export function isPublicBusinessId(id: string): boolean {
  return id.length > 0 && id.length <= PUBLIC_BUSINESS_ID_MAX_LENGTH &&
    id !== '.' && id !== '..' && !/^__.*__$/.test(id) &&
    !/[\/\\\s\u0000-\u001f\u007f]/.test(id);
}

async function requestPublicLookup<T>(params: URLSearchParams, signal?: AbortSignal): Promise<T> {
  const response = await fetch(`/api/businesses/public?${params}`, { signal });
  if (!response.ok) throw new Error('No se pudieron cargar los negocios.');
  return response.json();
}

export async function loadPublicBusinesses(ids: string[], signal?: AbortSignal): Promise<PublicBusiness[]> {
  const uniqueIds = [...new Set(ids.filter(isPublicBusinessId))];
  const businesses: PublicBusiness[] = [];

  for (let offset = 0; offset < uniqueIds.length; offset += PUBLIC_BUSINESS_BATCH_SIZE) {
    const params = new URLSearchParams();
    uniqueIds.slice(offset, offset + PUBLIC_BUSINESS_BATCH_SIZE).forEach((id) => params.append('id', id));
    const result = await requestPublicLookup<{ businesses: PublicBusiness[] }>(params, signal);
    businesses.push(...result.businesses);
  }

  return businesses;
}

export async function loadPublicBusinessSuggestions(query: string, signal?: AbortSignal) {
  const result = await requestPublicLookup<{ suggestions: PublicBusinessSuggestion[] }>(
    new URLSearchParams({ q: query.trim().slice(0, PUBLIC_BUSINESS_QUERY_MAX_LENGTH) }),
    signal,
  );
  return result.suggestions;
}
