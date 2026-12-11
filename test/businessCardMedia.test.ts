import { describe, expect, it } from 'vitest';
import { getPublicBusinessPhoto } from '../lib/businessCardMedia';

describe('getPublicBusinessPhoto', () => {
  it('uses only the profile logo selected by the business', () => {
    expect(getPublicBusinessPhoto({ logoUrl: 'https://cdn.example/profile.jpg' }))
      .toBe('https://cdn.example/profile.jpg');
  });

  it('does not substitute a cover, gallery photo, or generated placeholder', () => {
    expect(getPublicBusinessPhoto({ logoUrl: null }))
      .toBeNull();
    expect(getPublicBusinessPhoto({ logoUrl: 'data:image/svg+xml,%3Csvg%3Eplaceholder%3C/svg%3E' })).toBeNull();
    expect(getPublicBusinessPhoto({ logoUrl: 'javascript:alert(1)' })).toBeNull();
  });
});
