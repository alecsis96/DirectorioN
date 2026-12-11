import { describe, expect, it } from 'vitest';
import { getPublicBusinessPhoto } from '../lib/businessCardMedia';

describe('getPublicBusinessPhoto', () => {
  it('prefers an uploaded cover photo and then gallery photos', () => {
    expect(getPublicBusinessPhoto({ coverUrl: 'https://cdn.example/cover.jpg', image1: 'https://cdn.example/one.jpg' }))
      .toBe('https://cdn.example/cover.jpg');
    expect(getPublicBusinessPhoto({ image1: 'data:image/svg+xml,%3Csvg%3Eplaceholder%3C/svg%3E', images: [{ url: 'https://cdn.example/gallery.jpg' }] }))
      .toBe('https://cdn.example/gallery.jpg');
  });

  it('does not use generated placeholders or logos as business photos', () => {
    expect(getPublicBusinessPhoto({ coverUrl: 'data:image/svg+xml,%3Csvg%3Eplaceholder%3C/svg%3E', image1: null, images: [] }))
      .toBeNull();
  });
});
