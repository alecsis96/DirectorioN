import { describe, expect, it } from 'vitest';
import { getVerifiedFacebookPageUrl, normalizeFacebookPageUrl } from '../lib/facebookPublicLink';

describe('Facebook public link safety', () => {
  it('accepts HTTPS Facebook page URLs, but not non-Facebook origins or unsafe schemes', () => {
    expect(normalizeFacebookPageUrl('https://www.facebook.com/fixture-page')).toBe('https://www.facebook.com/fixture-page');
    expect(normalizeFacebookPageUrl('facebook.com/fixture-page')).toBe('https://facebook.com/fixture-page');
    expect(normalizeFacebookPageUrl('https://facebook.com.evil.example/page')).toBeNull();
    expect(normalizeFacebookPageUrl('javascript:alert(1)')).toBeNull();
    expect(normalizeFacebookPageUrl('https://facebook.com/login')).toBeNull();
  });

  it('hides links until an administrator has verified public visibility', () => {
    const url = 'https://www.facebook.com/fixture-page';
    expect(getVerifiedFacebookPageUrl(url, false)).toBeNull();
    expect(getVerifiedFacebookPageUrl(url, true)).toBe(url);
    expect(getVerifiedFacebookPageUrl('https://example.test/page', true)).toBeNull();
  });
});
