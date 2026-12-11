import { describe, expect, it } from 'vitest';
import { buildDirectoryViewHref } from '../lib/negociosView';

describe('directory map/list URL state', () => {
  it('adds map view without dropping existing filters', () => {
    expect(buildDirectoryViewHref('/negocios', '?g=food&quickFilter=delivery&q=pollo', 'map'))
      .toBe('/negocios?g=food&quickFilter=delivery&q=pollo&view=map');
  });

  it('clears only view when returning to list', () => {
    expect(buildDirectoryViewHref('/negocios', '?g=food&quickFilter=delivery&view=map', 'list'))
      .toBe('/negocios?g=food&quickFilter=delivery');
  });
});
