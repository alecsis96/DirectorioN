import { describe, expect, it } from 'vitest';

import { sortBusinessesByPublicCriterion } from '../lib/negociosFilters';
import type { BusinessPreview } from '../types/business';

const business = (name: string, createdAt?: string): BusinessPreview => ({
  id: name,
  name,
  category: 'Servicios',
  colonia: 'Centro',
  isOpen: 'si',
  address: '',
  createdAt,
});

describe('orden público del directorio', () => {
  it('ordena Nuevos por fecha descendente y desempata por nombre', () => {
    const items = [
      business('Ayer', '2026-12-10T12:00:00.000Z'),
      business('B nuevo', '2026-12-11T12:00:00.000Z'),
      business('A nuevo', '2026-12-11T12:00:00.000Z'),
      business('Sin fecha'),
    ];

    expect(sortBusinessesByPublicCriterion(items, 'recent').map((item) => item.name)).toEqual([
      'A nuevo',
      'B nuevo',
      'Ayer',
      'Sin fecha',
    ]);
  });
});
