import { describe, expect, it } from 'vitest';
import { buildDirectoryViewHref, normalizeLegacyDirectoryViewHref } from '../lib/negociosView';

describe('directory map/list URL state', () => {
  it('adds map view without dropping existing filters', () => {
    expect(buildDirectoryViewHref('/negocios', '?g=food&quickFilter=delivery&q=pollo', 'map'))
      .toBe('/negocios?g=food&quickFilter=delivery&q=pollo&view=map');
  });

  it('clears only view when returning to list', () => {
    expect(buildDirectoryViewHref('/negocios', '?g=food&quickFilter=delivery&view=map', 'list'))
      .toBe('/negocios?g=food&quickFilter=delivery');
  });

  it('normalizes old map links to list without losing query or filters', () => {
    expect(normalizeLegacyDirectoryViewHref('/negocios', '?g=food&quickFilter=open&q=pollo&view=map'))
      .toBe('/negocios?g=food&quickFilter=open&q=pollo');
  });
});
