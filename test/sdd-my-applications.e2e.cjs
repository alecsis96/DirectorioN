/* eslint-disable @typescript-eslint/no-require-imports, no-console */
const { chromium } = require('playwright');
const { initializeApp, deleteApp } = require('firebase-admin/app');
const { getFirestore, Timestamp } = require('firebase-admin/firestore');
const { getAuth } = require('firebase-admin/auth');
const assert = require('node:assert/strict');
const { mkdirSync } = require('node:fs');
const { dirname } = require('node:path');

const projectId = 'demo-yajagon-sdd';
const appUrl = process.env.SDD_APP_URL || 'http://127.0.0.1:3116';
const authUrl = 'http://127.0.0.1:9099';
const firestoreHost = '127.0.0.1:8080';
const apiKey = 'fake-api-key';

async function createEmulatorUser(email, password) {
  const response = await fetch(`${authUrl}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=${apiKey}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, returnSecureToken: true }),
  });
  const data = await response.json();
  assert.equal(response.ok, true, 'synthetic user must be created in the local Auth emulator');
  return data;
}

(async () => {
  assert.equal(new URL(appUrl).hostname, '127.0.0.1');
  assert.equal(new URL(authUrl).hostname, '127.0.0.1');
  assert.equal(firestoreHost, '127.0.0.1:8080');
  process.env.FIRESTORE_EMULATOR_HOST = firestoreHost;
  process.env.FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:9099';
  const adminApp = initializeApp({ projectId }, `sdd-mis-solicitudes-${Date.now()}`);
  const db = getFirestore(adminApp);
  const stamp = Timestamp.fromDate(new Date());
  const suffix = Date.now().toString();
  const email = `sdd-owner-${suffix}@example.test`;
  const password = `Synthetic-${suffix}-A1!`;
  let uid;
  const businessIds = [];
  const applicationIds = [];
  let browser;

  try {
    const authUser = await createEmulatorUser(email, password);
    uid = authUser.localId;
    const ownerBusinessId = `sdd-approved-${suffix}`;
    const needsInfoBusinessId = `sdd-needs-info-${suffix}`;
    const publishedBusinessId = `sdd-published-${suffix}`;
    const otherBusinessId = `sdd-other-owner-${suffix}`;
    const businessDocs = [
      [ownerBusinessId, {
        ownerId: uid, businessName: 'Negocio sintético aprobado', status: 'draft', businessStatus: 'draft',
        applicationStatus: 'approved', applicationSchemaVersion: 2, sourceApplicationId: `app-${suffix}`,
        createdAt: stamp, visibility: 'hidden',
      }],
      [needsInfoBusinessId, {
        ownerId: uid, businessName: 'Negocio sintético con cambios', status: 'draft', businessStatus: 'draft',
        applicationStatus: 'needs_info', informationRequest: { status: 'pending', message: 'Agrega la colonia de tu negocio.' },
        createdAt: stamp, visibility: 'hidden',
      }],
      [publishedBusinessId, {
        ownerId: uid, businessName: 'Negocio sintético publicado', status: 'published', businessStatus: 'published',
        applicationStatus: 'approved', createdAt: stamp, visibility: 'published',
      }],
      [otherBusinessId, {
        ownerId: 'unrelated-synthetic-owner', businessName: 'No debe aparecer', status: 'published', businessStatus: 'published',
        applicationStatus: 'approved', createdAt: stamp, visibility: 'published',
      }],
    ];
    for (const [id, data] of businessDocs) {
      await db.collection('businesses').doc(id).set(data);
      businessIds.push(id);
    }
    const applicationId = uid;
    await db.collection('applications').doc(applicationId).set({
      ownerId: uid, businessName: 'Solicitud inicial sintética', status: 'needs_info',
      informationRequest: { status: 'pending', message: 'Confirma el nombre comercial.' }, createdAt: stamp,
    });
    applicationIds.push(applicationId);

    browser = await chromium.launch({ headless: true, executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe' });
    const anonymousContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const anonymousPage = await anonymousContext.newPage();
    const pageErrors = [];
    const anonymousStatusRequests = [];
    anonymousPage.on('pageerror', (error) => pageErrors.push(error.message));
    anonymousPage.on('request', (request) => {
      if (request.url().includes('/api/solicitud/')) anonymousStatusRequests.push(request.url());
    });
    await anonymousPage.goto(`${appUrl}/mis-solicitudes`, { waitUntil: 'networkidle' });
    assert.match(await anonymousPage.locator('body').innerText(), /Inicia sesión con la cuenta/);
    assert.match(await anonymousPage.locator('body').innerText(), /El folio confirma que recibimos tu solicitud; no permite consultar su estado/);
    assert.equal(await anonymousPage.locator('input[type="email"]').count(), 0, 'email is not requested before sign-in');
    mkdirSync(dirname('test/artifacts/mis-solicitudes-390-logged-out.png'), { recursive: true });
    await anonymousPage.screenshot({ path: 'test/artifacts/mis-solicitudes-390-logged-out.png', fullPage: true });
    await anonymousPage.goto(`${appUrl}/solicitud/${encodeURIComponent(email)}`, { waitUntil: 'networkidle' });
    assert.match(await anonymousPage.locator('body').innerText(), /Inicia sesión con la cuenta usada/);
    assert.doesNotMatch(await anonymousPage.locator('body').innerText(), /Negocio sintético aprobado/);
    assert.deepEqual(anonymousStatusRequests, [], 'anonymous flow does not call the private status endpoint');
    await anonymousContext.close();

    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await context.addInitScript(({ key, authData }) => {
      localStorage.setItem(`firebase:authUser:${key}:[DEFAULT]`, JSON.stringify(authData));
    }, {
      key: apiKey,
      authData: {
        uid: authUser.localId,
        email: authUser.email,
        emailVerified: true,
        isAnonymous: false,
        providerData: [{ providerId: 'password', uid: authUser.email, displayName: null, email: authUser.email, phoneNumber: null, photoURL: null }],
        stsTokenManager: {
          refreshToken: authUser.refreshToken,
          accessToken: authUser.idToken,
          expirationTime: Date.now() + Number(authUser.expiresIn) * 1000,
        },
        createdAt: String(Date.now()),
        lastLoginAt: String(Date.now()),
        apiKey,
        appName: '[DEFAULT]',
      },
    });
    const page = await context.newPage();
    page.on('pageerror', (error) => pageErrors.push(error.message));
    await page.goto(`${appUrl}/mis-solicitudes`, { waitUntil: 'networkidle' });
    assert.match(await page.locator('body').innerText(), new RegExp(email.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
    await page.getByRole('button', { name: 'Consultar mis solicitudes' }).click();
    await page.waitForURL(/\/solicitud\//);
    await page.getByText('Aprobada para completar ficha').waitFor();
    await page.getByText('Falta información').first().waitFor();
    await page.getByText('Publicado', { exact: true }).waitFor();
    const statusText = await page.locator('body').innerText();
    assert.match(statusText, /Agrega la colonia de tu negocio/);
    assert.match(statusText, /La solicitud fue aprobada\. Completa tu ficha; aún no está publicada/);
    assert.match(statusText, /Negocio sintético publicado/);
    assert.doesNotMatch(statusText, /No debe aparecer/);
    assert.equal(await page.getByRole('link', { name: 'Ver mi negocio publicado' }).count(), 1);
    await page.screenshot({ path: 'test/artifacts/mis-solicitudes-390-authenticated.png', fullPage: true });

    await page.goto(`${appUrl}/solicitud/${encodeURIComponent(`other-${suffix}@example.test`)}`, { waitUntil: 'networkidle' });
    assert.match(await page.locator('body').innerText(), /no corresponde a la cuenta activa/);
    assert.doesNotMatch(await page.locator('body').innerText(), /Negocio sintético aprobado/);
    assert.deepEqual(pageErrors, [], 'no browser runtime errors');
    console.log('PASS local Firebase Auth/Firestore emulators: login first, no anonymous folio lookup, owner-only statuses, approved draft != published, info request, unrelated owner hidden; Chromium 390px.');
  } finally {
    if (browser) await browser.close();
    if (uid) await getAuth(adminApp).deleteUser(uid).catch(() => {});
    for (const id of businessIds) await db.collection('businesses').doc(id).delete().catch(() => {});
    for (const id of applicationIds) await db.collection('applications').doc(id).delete().catch(() => {});
    await deleteApp(adminApp);
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
