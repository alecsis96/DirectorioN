/* eslint-disable no-console, @typescript-eslint/no-require-imports */
const assert = require('node:assert/strict');
const { initializeApp: initializeAdminApp, deleteApp: deleteAdminApp } = require('firebase-admin/app');
const { getAuth: getAdminAuth } = require('firebase-admin/auth');
const { getFirestore } = require('firebase-admin/firestore');
const { initializeApp, deleteApp } = require('firebase/app');
const { getAuth, connectAuthEmulator, createUserWithEmailAndPassword, getIdToken, deleteUser } = require('firebase/auth');

const baseUrl = process.env.TEST_BASE_URL || 'http://127.0.0.1:3115';
const projectId = 'demo-yajagon-sdd';
const businessId = `sdd-facebook-${Date.now()}`;
const email = `${businessId}@example.test`;
const password = `Tmp-${Date.now()}-xA9!`;

async function main() {
  assert.equal(new URL(baseUrl).hostname, '127.0.0.1', 'API requests stay on loopback');
  assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST, '127.0.0.1:9099', 'auth uses only the local emulator');
  assert.equal(process.env.FIRESTORE_EMULATOR_HOST, '127.0.0.1:8080', 'Firestore uses only the local emulator');
  const adminApp = initializeAdminApp({ projectId }, `sdd-admin-${Date.now()}`);
  const adminAuth = getAdminAuth(adminApp);
  const db = getFirestore(adminApp);
  const app = initializeApp({ apiKey: 'fake-api-key', authDomain: 'localhost', projectId }, `sdd-client-${Date.now()}`);
  const auth = getAuth(app);
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  let user;
  try {
    const unauthorized = await fetch(`${baseUrl}/api/admin/facebook-public-link`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ businessId, verified: true }) });
    assert.equal(unauthorized.status, 401, 'endpoint rejects missing admin token');
    user = (await createUserWithEmailAndPassword(auth, email, password)).user;
    await adminAuth.setCustomUserClaims(user.uid, { admin: true });
    const token = await getIdToken(user, true);
    const headers = { 'content-type': 'application/json', authorization: `Bearer ${token}` };
    const ref = db.doc(`businesses/${businessId}`);
    await ref.set({ name: 'Ficha sintética Facebook', businessStatus: 'published', Facebook: 'https://www.facebook.com/sdd-fixture-page', facebookPublicVerified: false });
    const invalidEdit = await fetch(`${baseUrl}/api/businesses/update`, { method: 'POST', headers, body: JSON.stringify({ businessId, updates: { Facebook: 'https://outside.example/not-facebook' } }) });
    assert.equal(invalidEdit.status, 400, 'editing rejects a non-Facebook origin on the server');
    assert.equal((await ref.get()).data().Facebook, 'https://www.facebook.com/sdd-fixture-page', 'invalid edit does not change the synthetic record');
    const enabled = await fetch(`${baseUrl}/api/admin/facebook-public-link`, { method: 'POST', headers, body: JSON.stringify({ businessId, verified: true }) });
    assert.equal(enabled.status, 200, 'admin can explicitly approve a valid Facebook link on a published synthetic record');
    assert.equal((await ref.get()).data().facebookPublicVerified, true, 'approval is recorded in the emulator');
    const hidden = await fetch(`${baseUrl}/api/admin/facebook-public-link`, { method: 'POST', headers, body: JSON.stringify({ businessId, verified: false }) });
    assert.equal(hidden.status, 200, 'admin can revoke visibility');
    assert.equal((await ref.get()).data().facebookPublicVerified, false, 'revocation hides it immediately');
    await ref.update({ Facebook: 'https://outside.example/not-facebook' });
    const invalid = await fetch(`${baseUrl}/api/admin/facebook-public-link`, { method: 'POST', headers, body: JSON.stringify({ businessId, verified: true }) });
    assert.equal(invalid.status, 409, 'invalid origins cannot be approved');
    assert.equal((await ref.get()).data().facebookPublicVerified, false, 'invalid link stays hidden');
    console.log('PASS: admin link approval/revocation and invalid-origin rejection against Auth/Firestore emulators.');
  } finally {
    await db.doc(`businesses/${businessId}`).delete().catch(() => undefined);
    if (user) {
      await adminAuth.deleteUser(user.uid).catch(() => undefined);
      await deleteUser(user).catch(() => undefined);
    }
    await deleteAdminApp(adminApp);
    await deleteApp(app);
  }
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
