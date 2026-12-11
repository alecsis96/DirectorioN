import { describe, expect, it } from 'vitest';
import { parseListingReturnState } from '../lib/listingReturn';

describe('directory return state', () => {
  it('parses a same-origin directory URL and scroll position', () => {
    expect(parseListingReturnState(JSON.stringify({ businessId: 'demo', href: '/negocios?g=food&q=pollo', scrollY: 640, savedAt: 123 })))
      .toEqual({ businessId: 'demo', href: '/negocios?g=food&q=pollo', scrollY: 640, savedAt: 123 });
  });
  it('rejects external URLs and malformed data', () => {
    expect(parseListingReturnState(JSON.stringify({ businessId: 'demo', href: 'https://example.test', scrollY: 1, savedAt: 123 }))).toBeNull();
    expect(parseListingReturnState('{bad')).toBeNull();
  });
});
