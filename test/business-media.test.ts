// @vitest-environment node
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DELETE, POST } from '../app/api/businesses/media/route';

const test = vi.hoisted(() => {
  const records = new Map<string, Record<string, unknown>>();
  const snapshot = (id: string) => ({ data: () => records.get(id) });
  const writes = vi.fn((ref: { id: string }, values: Record<string, unknown>) => {
    records.set(ref.id, { ...records.get(ref.id), ...values });
  });
  const db = {
    collection: () => ({ doc: (id: string) => ({ id, get: async () => snapshot(id) }) }),
    runTransaction: (fn: (tx: unknown) => unknown) => fn({
      get: async (ref: { id: string }) => snapshot(ref.id), set: writes,
    }),
  };
  const verifyIdToken = vi.fn(async (token: string) => {
    if (token === 'invalid') throw new Error('Test authentication failure');
    return { uid: token, admin: token === 'admin' };
  });
  return { records, writes, db, verifyIdToken };
});

vi.mock('server-only', () => ({}));
vi.mock('../lib/server/firebaseAdmin', () => ({
  getAdminFirestore: () => test.db,
  getAdminAuth: () => ({ verifyIdToken: test.verifyIdToken }),
}));

const pngHeader = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
const previous = { url: 'https://res.cloudinary.com/test/image/upload/old.png', publicId: 'yajagon-media/a/logo/old' };
const provider = vi.fn(async (input: URL | RequestInfo, options?: RequestInit) => {
  const form = options?.body as FormData;
  const publicId = String(form.get('public_id'));
  if (String(input).endsWith('/destroy')) return Response.json({ result: 'ok' });
  return Response.json({
    public_id: publicId,
    secure_url: `https://res.cloudinary.com/test/image/upload/${publicId}.png`,
  });
});

function upload(token = 'owner-a', kind = 'logo', id = 'a', body: BodyInit = pngHeader) {
  return new NextRequest(`https://example.test/api/businesses/media?businessId=${id}&kind=${kind}`, {
    method: 'POST', body,
    headers: { 'content-type': 'image/png', authorization: `Bearer ${token}` },
  });
}

function remove(token = 'owner-a', kind = 'logo', id = 'a', image = previous) {
  return new NextRequest(`https://example.test/api/businesses/media?businessId=${id}&kind=${kind}`, {
    method: 'DELETE', body: JSON.stringify(image),
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  test.records.clear();
  test.records.set('a', {
    name: 'Business A', ownerId: 'owner-a', businessStatus: 'draft',
    logoUrl: previous.url, logoPublicId: previous.publicId, managedImageIds: [previous.publicId],
  });
  test.records.set('b', { name: 'Business B', ownerId: 'owner-b', businessStatus: 'draft' });
  vi.stubGlobal('fetch', provider);
  vi.stubEnv('CLOUDINARY_CLOUD_NAME', 'test');
  vi.stubEnv('CLOUDINARY_API_KEY', 'test-key');
  vi.stubEnv('CLOUDINARY_API_SECRET', 'test-value');
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('business media authorization', () => {
  it('denies cross-business changes and invalid authentication before calling the provider', async () => {
    expect((await POST(upload('owner-b'))).status).toBe(403);
    expect((await DELETE(remove('owner-b'))).status).toBe(403);
    expect((await POST(upload('invalid'))).status).toBe(401);
    expect(test.verifyIdToken).toHaveBeenCalledWith('invalid', true);
    expect(provider).not.toHaveBeenCalled();
    expect(test.writes).not.toHaveBeenCalled();
  });

  it('saves the new image before removing the previous managed image', async () => {
    provider.mockImplementationOnce(async (_input, options) => {
      const form = options?.body as FormData;
      const publicId = String(form.get('public_id'));
      expect(publicId).toMatch(/^yajagon-media\/a\/logo\//);
      expect(form.get('overwrite')).toBe('false');
      expect(form.get('signature')).toBeTruthy();
      expect(form.has('upload_preset')).toBe(false);
      return Response.json({ public_id: publicId, secure_url: `https://res.cloudinary.com/test/image/upload/${publicId}.png` });
    });
    provider.mockImplementationOnce(async (_input, options) => {
      expect(test.records.get('a')?.logoPublicId).not.toBe(previous.publicId);
      expect((options?.body as FormData).get('public_id')).toBe(previous.publicId);
      return Response.json({ result: 'ok' });
    });
    const response = await POST(upload());
    expect(response.status).toBe(200);
    const { image } = await response.json();
    expect(test.records.get('a')).toMatchObject({ logoPublicId: image.publicId, managedImageIds: [image.publicId] });
  });

  it('detaches a historical reference without destroying an unverified provider asset', async () => {
    const historical = { ...previous, publicId: 'shared-or-historical' };
    test.records.set('a', { ...test.records.get('a'), logoPublicId: historical.publicId, managedImageIds: [] });
    const response = await DELETE(remove('owner-a', 'logo', 'a', historical));
    expect(response.status).toBe(200);
    expect(test.records.get('a')).toMatchObject({ logoUrl: null, logoPublicId: null });
    expect(provider).not.toHaveBeenCalled();
  });

  it('preserves the current record on a provider upload failure and rejects stale removal', async () => {
    provider.mockResolvedValueOnce(Response.json({ error: 'internal provider response' }, { status: 500 }));
    const failed = await POST(upload());
    expect(failed.status).toBe(502);
    expect(await failed.text()).not.toContain('internal provider response');
    expect(test.records.get('a')?.logoPublicId).toBe(previous.publicId);
    expect((await DELETE(remove('owner-a', 'logo', 'a', { ...previous, url: 'stale' }))).status).toBe(409);
    expect(test.writes).not.toHaveBeenCalled();
    expect(provider).toHaveBeenCalledTimes(1);
  });

  it('keeps the saved change when provider cleanup fails', async () => {
    provider.mockResolvedValueOnce(Response.json({ result: 'unexpected' }));
    const response = await DELETE(remove());
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ image: null, cleanupPending: true });
    expect(test.records.get('a')?.logoUrl).toBeNull();
  });

  it('validates media content and size, and enforces the gallery limit before upload', async () => {
    expect((await POST(upload('owner-a', 'gallery', 'a', 'not a png'))).status).toBe(415);
    expect((await POST(upload('owner-a', 'gallery', 'a', new Uint8Array(4 * 1024 * 1024 + 1)))).status).toBe(413);
    test.records.set('a', { ...test.records.get('a'), images: [previous, { ...previous, url: 'two' }] });
    expect((await POST(upload('owner-a', 'gallery'))).status).toBe(409);
    expect(provider).not.toHaveBeenCalled();
  });

  it('keeps published edits restricted to admin and returns a reviewed draft on edits', async () => {
    test.records.set('a', { ...test.records.get('a'), businessStatus: 'published' });
    expect((await POST(upload())).status).toBe(409);
    expect((await POST(upload('admin'))).status).toBe(200);
    test.records.set('b', { ...test.records.get('b'), businessStatus: 'in_review' });
    expect((await POST(upload('owner-b', 'cover', 'b'))).status).toBe(200);
    expect(test.records.get('b')).toMatchObject({ businessStatus: 'draft', reviewInvalidatedBy: 'owner-b' });
  });
});
