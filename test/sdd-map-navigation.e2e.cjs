/* eslint-disable @typescript-eslint/no-require-imports, no-console */
const { chromium } = require('playwright');
const { initializeApp, deleteApp } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const assert = require('node:assert/strict');

const appUrl = process.env.SDD_APP_URL || 'http://127.0.0.1:3116';
const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || 'demo-yajagon-sdd';
const firestoreHost = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080';
const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST || '127.0.0.1:9099';
const fixtureId = `sdd-map-${Date.now()}`;

(async () => {
  assert.equal(new URL(appUrl).hostname, '127.0.0.1', 'only loopback app URL is allowed');
  assert.equal(projectId, 'demo-yajagon-sdd', 'only the demo Firebase project is allowed');
  assert.equal(firestoreHost, '127.0.0.1:8080');
  assert.equal(authHost, '127.0.0.1:9099');
  process.env.FIRESTORE_EMULATOR_HOST = firestoreHost;
  process.env.FIREBASE_AUTH_EMULATOR_HOST = authHost;
  const adminApp = initializeApp({ projectId }, `sdd-map-nav-${Date.now()}`);
  const db = getFirestore(adminApp);
  let browser;
  let externalMapRequests = 0;
  try {
    await db.collection('businesses').doc(fixtureId).set({
      name: 'ZZ fixture mapa con entrega', category: 'Restaurante', categoryId: 'restaurantes',
      categoryGroupId: 'food', businessStatus: 'published', status: 'published', isActive: true,
      plan: 'free', hasEnvio: true, isOpen: 'no', createdAt: new Date(),
    });
    browser = await chromium.launch({ headless: true, executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe' });
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await context.route('https://maps.googleapis.com/**', async (route) => {
      externalMapRequests += 1;
      await route.abort();
    });
    const page = await context.newPage();
    const pageErrors = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));

    await page.goto(`${appUrl}/negocios?g=food&quickFilter=delivery`, { waitUntil: 'networkidle' });
    await page.getByText('ZZ fixture mapa con entrega', { exact: true }).waitFor();
    console.log('initial', page.url(), await page.evaluate(() => history.length));
    const mapButton = page.getByRole('button', { name: 'Mapa', exact: true });
    assert.equal(await mapButton.isVisible(), true, 'map switch is available on mobile');
    await mapButton.click();
    await page.waitForURL(/view=map/);
    console.log('map', page.url(), await page.evaluate(() => history.length));
    assert.match(page.url(), /[?&]g=food(?:&|$)/);
    assert.match(page.url(), /[?&]quickFilter=delivery(?:&|$)/);

    await page.goBack({ waitUntil: 'networkidle' });
    console.log('back', page.url());
    await page.waitForURL((url) => url.searchParams.get('view') !== 'map');
    assert.equal(new URL(page.url()).searchParams.get('g'), 'food', `group filter after back: ${page.url()}`);
    assert.equal(new URL(page.url()).searchParams.get('quickFilter'), 'delivery');
    await page.reload({ waitUntil: 'networkidle' });
    assert.equal(new URL(page.url()).searchParams.get('quickFilter'), 'delivery', 'filter survives reload');
    await page.getByText('ZZ fixture mapa con entrega', { exact: true }).waitFor();

    await page.goto(`${appUrl}/negocios?g=food&quickFilter=delivery&view=map`, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: 'Mapa', exact: true }).waitFor();
    assert.equal(new URL(page.url()).searchParams.get('view'), 'map', 'direct map URL is restored');
    await page.getByText('No se pudo cargar el mapa').waitFor({ timeout: 15000 });
    assert.equal(externalMapRequests, 0, 'no Google Maps network request was allowed');
    assert.deepEqual(pageErrors, [], 'no browser runtime errors');
    await page.screenshot({ path: 'test/artifacts/map-unavailable-390.png', fullPage: true });
    console.log('PASS loopback demo emulator: mobile map control, query/filter preservation on click/back/reload/direct URL. Google Maps API not configured; fallback shown and all external map requests blocked.');
    await context.close();
  } finally {
    if (browser) await browser.close();
    await db.collection('businesses').doc(fixtureId).delete().catch(() => undefined);
    await deleteApp(adminApp);
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
