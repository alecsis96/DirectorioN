// @vitest-environment node
import { expect, it } from 'vitest';

const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST;
const firestoreHost = process.env.FIRESTORE_EMULATOR_HOST;
const emulator = authHost === '127.0.0.1:9099' && firestoreHost === '127.0.0.1:8080';

it.skipIf(!emulator)('activates one private draft with a verified emulator account and blocks other readers', async () => {
  const project = 'demo-claim-e2e';
  process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID = project;
  process.env.PUBLIC_APPLICATION_V2_ENABLED = 'true';
  process.env.OWNER_DRAFT_ACTIVATION_ENABLED = 'true';

  const { getAdminAuth, getAdminFirestore } = await import('../lib/server/firebaseAdmin');
  const { POST } = await import('../app/api/public-applications/activate-draft/route');
  const database = getAdminFirestore();
  const admin = getAdminAuth();
  const owner = await admin.createUser({ email: 'draft-owner@example.test', emailVerified: true, password: 'emulator-password' });
  await admin.createUser({ email: 'draft-other@example.test', emailVerified: true, password: 'emulator-password' });
  async function login(email: string) {
    const response = await fetch(`http://${authHost}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: 'emulator-password', returnSecureToken: true }),
    });
    expect(response.ok).toBe(true);
    return (await response.json()).idToken as string;
  }

  const ownerToken = await login('draft-owner@example.test');
  const otherToken = await login('draft-other@example.test');
  const folio = 'YJG-2026-A23456789B';
  const now = new Date();
  await database.collection('applications').doc('pilot-application').create({
    schemaVersion: 2, status: 'submitted', businessId: null, publicReference: folio,
    ownerEmail: owner.email, business: { businessName: 'Tienda piloto' }, createdAt: now, updatedAt: now,
  });
  await database.collection('applicationRiskAssessments').doc('pilot-application').create({
    applicationId: 'pilot-application', evaluatorVersion: 1, riskLevel: 'low', riskScore: 0, signals: [],
  });

  async function activate(token: string) {
    const response = await POST(new Request('http://localhost/api/public-applications/activate-draft', {
      method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ folio }),
    }));
    return response.json();
  }

  expect(await activate(otherToken)).toEqual({ status: 'unavailable' });
  const [first, retry] = await Promise.all([activate(ownerToken), activate(ownerToken)]);
  expect(first).toMatchObject({ status: 'ready' });
  expect(retry).toEqual(first);
  const draft = await database.collection('businesses').doc(first.businessId).get();
  expect(draft.data()).toMatchObject({ ownerId: owner.uid, businessStatus: 'draft', visibility: 'hidden' });
  const firestoreUrl = `http://${firestoreHost}/v1/projects/${project}/databases/(default)/documents/businesses/${draft.id}`;
  expect((await fetch(firestoreUrl, { headers: { Authorization: `Bearer ${ownerToken}` } })).status).toBe(200);
  expect((await fetch(firestoreUrl, { headers: { Authorization: `Bearer ${otherToken}` } })).status).toBe(403);
  expect((await fetch(firestoreUrl)).status).toBe(403);
}, 30_000);
