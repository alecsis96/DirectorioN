// @vitest-environment node
import { NextRequest } from 'next/server';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { GET } from '../app/api/businesses/public/route';
import BusinessDetailPage from '../app/negocios/[id]/page';
import { transformBusinessForAlgolia } from '../lib/algoliaIndexing';
import { pickBusinessPreview } from '../types/business';

const firestore = vi.hoisted(() => {
  const records: Record<string, Record<string, unknown>> = {
    visible: {
      id: 'private-document-field',
      name: 'Café visible',
      category: 'Cafetería',
      businessStatus: 'published',
      ownerEmail: 'private-owner@example.test',
      ownerId: 'private-owner-id',
      contactEmail: 'private-contact@example.test',
      emailContact: 'private-contact@example.test',
      reviewChangesRequest: { message: 'private-review-message' },
      paymentHistory: [{ date: 'private-payment' }],
      stripeCustomerId: 'private-stripe',
      images: [{ url: 'https://example.test/coffee.jpg', publicId: 'private-image-id' }],
      horarios: {
        lunes: { abierto: true, desde: '08:00', hasta: '18:00', note: 'private-hour-note' },
        internal: 'private-hour-field',
      },
      location: { lat: 16.9, lng: -92.8, note: 'private-location-note' },
      phone: '9190000000',
      reviewCount: 4,
    },
    hidden: { name: 'Café oculto', businessStatus: 'published', visibility: 'hidden' },
    paused: { name: 'Café pausado', businessStatus: 'published', isActive: false },
    draft: { name: 'Café en borrador', businessStatus: 'draft' },
  };
  const snapshot = (id: string) => ({ id, data: () => records[id] });
  const list = vi.fn(async () => ({ docs: Object.keys(records).map(snapshot) }));
  const collection = {
    doc: (id: string) => ({ id, get: async () => snapshot(id) }),
    where: () => ({ select: () => ({ limit: () => ({ get: list }) }) }),
  };
  const getAll = vi.fn(async (...refs: { id: string }[]) => refs.map(({ id }) => snapshot(id)));
  return { records, list, getAll, db: { collection: () => collection, getAll } };
});

vi.mock('server-only', () => ({}));
vi.mock('../lib/server/firebaseAdmin', () => ({ getAdminFirestore: () => firestore.db }));
vi.mock('../components/BusinessDetailView', () => ({
  default: ({ business }: { business: unknown }) => <pre>{JSON.stringify(business)}</pre>,
}));

const request = (query: string, client = '198.51.100.1') => new NextRequest(
  `https://example.test/api/businesses/public?${query}`, { headers: { 'x-forwarded-for': client } },
);

describe('public business data', () => {
  it('returns only published public projections, deduplicates IDs and treats private and missing alike', async () => {
    const response = await GET(request('id=visible&id=hidden&id=paused&id=draft&id=missing&id=visible'));
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    const { businesses } = await response.json();
    expect(businesses).toHaveLength(1);
    expect(businesses[0]).toMatchObject({
      id: 'visible',
      name: 'Café visible',
      phone: '9190000000',
      reviewCount: 4,
      images: [{ url: 'https://example.test/coffee.jpg' }],
      horarios: { lunes: { abierto: true, desde: '08:00', hasta: '18:00' } },
      location: { lat: 16.9, lng: -92.8 },
    });
    expect(JSON.stringify(businesses)).not.toContain('private-');
    expect(firestore.getAll.mock.calls.at(-1)).toHaveLength(5);
  });

  it('excludes private fields from detail HTML, previews, and the new Algolia record', async () => {
    const page = await BusinessDetailPage({ params: Promise.resolve({ id: 'visible' }) });
    const html = renderToStaticMarkup(page);
    expect(html).toContain('Café visible');
    for (const field of ['ownerEmail', 'ownerId', 'publicId', 'paymentHistory', 'private-']) {
      expect(html).not.toContain(field);
    }
    const business = { ...firestore.records.visible, id: 'visible', name: 'Café visible' };
    expect(JSON.stringify(pickBusinessPreview(business))).not.toContain('private-');
    expect(JSON.stringify(transformBusinessForAlgolia(business))).not.toContain('private-');
  });

  it('offers minimal suggestions and reuses the bounded candidate query', async () => {
    const responses = await Promise.all([GET(request('q=caf')), GET(request('q=visible'))]);
    for (const response of responses) {
      expect(await response.json()).toEqual({
        suggestions: [{ id: 'visible', name: 'Café visible', category: expect.any(String) }],
      });
    }
    expect(firestore.list).toHaveBeenCalledTimes(1);
  });

  it('rejects invalid, mixed and oversized requests without reading individual documents', async () => {
    const reads = firestore.getAll.mock.calls.length;
    for (const query of ['id=', 'id=folder%2Fid', 'q=x', 'q=coffee&id=visible',
      'id=visible&unexpected=true', Array(21).fill('id=visible').join('&')]) {
      expect((await GET(request(query))).status).toBe(400);
    }
    expect(firestore.getAll).toHaveBeenCalledTimes(reads);
  });

  it('bounds repeated requests and returns a generic provider failure', async () => {
    firestore.getAll.mockRejectedValueOnce(new Error('internal provider details'));
    const unavailable = await GET(request('id=visible'));
    expect(unavailable.status).toBe(503);
    expect(await unavailable.json()).toEqual({ error: 'No se pudieron cargar los negocios.' });

    const repeated = request('id=', '198.51.100.2');
    for (let index = 0; index < 60; index++) expect((await GET(repeated)).status).toBe(400);
    const blocked = await GET(repeated);
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers.get('retry-after'))).toBeGreaterThan(0);
  });
});
