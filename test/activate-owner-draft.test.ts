// @vitest-environment node
import { expect, it, vi } from 'vitest';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { activateOwnerDraft } from '../lib/server/activateOwnerDraft';

const folio = 'YJG-2026-A23456789B';
const actor = { uid: 'owner-1', email: 'owner@example.test', email_verified: true } as DecodedIdToken;
type Database = NonNullable<Parameters<typeof activateOwnerDraft>[2]>;

function setup(riskScore = 0, hasRisk = true) {
  const documents = new Map<string, Record<string, unknown>>([
    ['applications/app-1', {
      schemaVersion: 2, status: 'submitted', businessId: null, publicReference: folio,
      ownerEmail: actor.email, business: { businessName: 'Tienda local' }, createdAt: new Date(), updatedAt: new Date(),
    }],
  ]);
  if (hasRisk) documents.set('applicationRiskAssessments/app-1', {
    applicationId: 'app-1', evaluatorVersion: 1, riskLevel: riskScore ? 'medium' : 'low',
    riskScore, signals: riskScore ? [{}] : [],
  });
  const doc = (path: string) => ({ path, id: path.split('/').pop()! });
  const write = vi.fn((ref: ReturnType<typeof doc>, data: Record<string, unknown>) => documents.set(ref.path, data));
  const query = vi.fn(() => ({
    limit: () => ({ get: async () => ({ size: 1, docs: [{ ref: doc('applications/app-1') }] }) }),
  }));
  const db = {
    collection: (name: string) => ({
      where: query,
      doc: (id = 'draft-1') => doc(`${name}/${id}`),
    }),
    runTransaction: async (operation: (transaction: unknown) => Promise<unknown>) => operation({
      get: async (ref: ReturnType<typeof doc>) => ({
        id: ref.id, exists: documents.has(ref.path), data: () => documents.get(ref.path),
        get: (key: string) => documents.get(ref.path)?.[key],
      }),
      create: write,
      update: (ref: ReturnType<typeof doc>, data: Record<string, unknown>) =>
        write(ref, { ...documents.get(ref.path), ...data }),
    }),
  } as unknown as Database;
  return { db, documents, write, query };
}

it('binds a new hidden draft to the verified applicant and reuses it on retry', async () => {
  const state = setup();
  await expect(activateOwnerDraft(folio, actor, state.db)).resolves.toEqual({ status: 'ready', businessId: 'draft-1' });
  expect(state.documents.get('businesses/draft-1')).toMatchObject({
    ownerId: actor.uid, sourceApplicationId: 'app-1', businessStatus: 'draft', visibility: 'hidden',
  });
  await expect(activateOwnerDraft(folio, actor, state.db)).resolves.toEqual({ status: 'ready', businessId: 'draft-1' });
  expect(state.write).toHaveBeenCalledTimes(3);
});

it('rejects unverified and different accounts without writing', async () => {
  const state = setup();
  await expect(activateOwnerDraft(folio, { ...actor, email_verified: false }, state.db)).resolves.toEqual({ status: 'unavailable' });
  expect(state.query).not.toHaveBeenCalled();
  await expect(activateOwnerDraft(folio, { ...actor, email: 'other@example.test' }, state.db)).resolves.toEqual({ status: 'unavailable' });
  expect(state.write).not.toHaveBeenCalled();
});

it('waits for screening and leaves potential duplicates for review', async () => {
  const pending = setup(0, false);
  const duplicate = setup(40);
  await expect(activateOwnerDraft(folio, actor, pending.db)).resolves.toEqual({ status: 'pending' });
  await expect(activateOwnerDraft(folio, actor, duplicate.db)).resolves.toEqual({ status: 'review' });
  expect(pending.write).not.toHaveBeenCalled();
  expect(duplicate.write).not.toHaveBeenCalled();
});
