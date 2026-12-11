export const LISTING_RETURN_KEY = 'yajagon:listing-return';
export const LISTING_SCROLL_KEY = 'yajagon:listing-scroll';

export type ListingReturnState = { businessId: string; href: string; scrollY: number; savedAt: number };

export function parseListingReturnState(raw: string | null): ListingReturnState | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<ListingReturnState>;
    if (typeof value.businessId !== 'string' || typeof value.href !== 'string' || !value.href.startsWith('/negocios')) return null;
    if (typeof value.scrollY !== 'number' || typeof value.savedAt !== 'number') return null;
    return value as ListingReturnState;
  } catch {
    return null;
  }
}
