/* eslint-disable @typescript-eslint/no-require-imports, no-console */
const { chromium } = require('playwright');
const { initializeApp, deleteApp } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const assert = require('node:assert/strict');

const projectId = 'demo-yajagon-sdd';
const baseUrl = process.env.TEST_BASE_URL || 'http://127.0.0.1:3113';
const fixtureId = 'candidate-combined-service-delivery';
const fixtureName = 'Servicio candidato con entrega';

async function main() {
  assert.equal(new URL(baseUrl).hostname, '127.0.0.1', 'browser stays on loopback');
  assert.equal(process.env.FIRESTORE_EMULATOR_HOST, '127.0.0.1:8080', 'Firestore uses only the local demo emulator');
  assert.equal(process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID, projectId, 'Firebase project is the synthetic demo project');

  const adminApp = initializeApp({ projectId }, `candidate-combined-${Date.now()}`);
  const db = getFirestore(adminApp);
  const serviceRef = db.collection('businesses').doc(fixtureId);
  assert.equal((await serviceRef.get()).exists, false, 'temporary fixture ID is unused');
  await serviceRef.set({
    name: fixtureName,
    category: 'Servicios Generales',
    categoryId: 'servicios_generales',
    categoryGroupId: 'services',
    colonia: 'Centro',
    businessStatus: 'published',
    visibility: 'published',
    adminStatus: 'active',
    isActive: true,
    plan: 'free',
    hasEnvio: true,
    hours: 'lunes, martes, miercoles, jueves, viernes, sabado, domingo 00:00 - 23:59',
    phone: '9610000000',
    createdAt: new Date(),
  });

  let browser;
  const pageErrors = [];
  try {
    browser = await chromium.launch({ headless: true, executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe' });
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await context.route('**/*', async (route) => {
      const url = new URL(route.request().url());
      if (url.hostname === '127.0.0.1' || url.hostname === 'localhost' || url.protocol === 'data:' || url.protocol === 'blob:') {
        await route.continue();
      } else {
        await route.abort();
      }
    });
    const page = await context.newPage();
    page.on('pageerror', (error) => pageErrors.push(error.message));
    const visibleBusinesses = () => page.locator('main article');
    const expectNames = async (expected, label) => {
      const names = await visibleBusinesses().locator('h3').allTextContents();
      assert.deepEqual(names.map((name) => name.trim()).sort(), [...expected].sort(), label);
    };
    const assertNoOverflow = async (label) => {
      const { width, viewport } = await page.evaluate(() => ({ width: document.documentElement.scrollWidth, viewport: innerWidth }));
      assert.ok(width <= viewport, `${label}: horizontal overflow ${width}px > ${viewport}px`);
    };
    const clickFood = async () => {
      await page.goto(`${baseUrl}/`, { waitUntil: 'networkidle' });
      await page.getByRole('link', { name: /^Comida/ }).click();
      await page.waitForURL(/g=food/);
      await page.locator('main article').first().waitFor();
      assert.equal(new URL(page.url()).searchParams.get('g'), 'food');
      await expectNames(['Pollería smoke de prueba', 'Pollería de prueba'], 'food group shows its two synthetic records');
    };

    // Mobile Home and category navigation.
    await page.goto(`${baseUrl}/`, { waitUntil: 'networkidle' });
    assert.equal(await page.locator('#home-search:visible').count(), 1, 'one visible search on mobile Home');
    for (const category of ['Comida', 'Servicios']) {
      assert.equal(await page.getByRole('link', { name: new RegExp(`^${category}`) }).count(), 1, `${category} is available from Home`);
    }
    await assertNoOverflow('Home at 390px');
    await page.screenshot({ path: 'test/artifacts/candidate-home-390.png', fullPage: true });

    await clickFood();
    const stickyNav = page.locator('nav.sticky');
    assert.equal(await page.locator('input[placeholder="Buscar..."]:visible').count(), 1, 'one visible mobile directory search');
    await assertNoOverflow('food results at 390px');
    await stickyNav.getByRole('button', { name: 'Con entrega' }).click();
    await page.waitForURL(/g=food.*quickFilter=delivery|quickFilter=delivery.*g=food/);
    assert.equal(new URL(page.url()).searchParams.get('g'), 'food', 'category remains selected after delivery click');
    assert.equal(new URL(page.url()).searchParams.get('quickFilter'), 'delivery');
    await expectNames(['Pollería de prueba'], 'Comida + Con entrega returns only the food fixture with delivery');
    await page.screenshot({ path: 'test/artifacts/candidate-directory-390.png', fullPage: true });
    await page.reload({ waitUntil: 'networkidle' });
    assert.equal(new URL(page.url()).searchParams.get('g'), 'food', 'category persists after reload');
    assert.equal(new URL(page.url()).searchParams.get('quickFilter'), 'delivery', 'quick filter persists after reload');
    await expectNames(['Pollería de prueba'], 'combined filter result survives reload');
    await page.goBack({ waitUntil: 'networkidle' });
    assert.equal(new URL(page.url()).searchParams.get('g'), 'food', 'Back returns to category-only state');
    assert.equal(new URL(page.url()).searchParams.has('quickFilter'), false, 'Back removes only the quick filter');
    await expectNames(['Pollería smoke de prueba', 'Pollería de prueba'], 'Back restores both food records');

    // Direct URL and independent filter removal.
    await page.goto(`${baseUrl}/negocios?g=food&quickFilter=delivery`, { waitUntil: 'networkidle' });
    await expectNames(['Pollería de prueba'], 'direct combined URL renders the one matching food record');
    await page.locator('main header').getByRole('button', { name: /Con entrega/ }).click();
    await page.waitForTimeout(500);
    const clearedFilterUrl = new URL(page.url());
    assert.equal(clearedFilterUrl.searchParams.get('g'), 'food', `removing delivery preserves food category: ${page.url()}`);
    assert.equal(clearedFilterUrl.searchParams.has('quickFilter'), false, `delivery chip removes its parameter: ${page.url()}`);
    await expectNames(['Pollería smoke de prueba', 'Pollería de prueba'], 'removing delivery retains food category');
    await page.locator('input[placeholder="Buscar..."]:visible').fill('Pollería smoke');
    await page.waitForURL(/q=Poller%C3%ADa/);
    await expectNames(['Pollería smoke de prueba'], 'search combines with current category');
    await page.locator('input[placeholder="Buscar..."]:visible').fill('');
    await page.waitForFunction(() => !new URLSearchParams(location.search).has('q'));
    await expectNames(['Pollería smoke de prueba', 'Pollería de prueba'], 'clearing search restores category results');
    await page.getByRole('button', { name: 'Limpiar filtros' }).click();
    await page.waitForFunction(() => {
      const params = new URLSearchParams(location.search);
      return !params.has('g') && !params.has('quickFilter');
    });

    // Open now with a verified all-day synthetic schedule, plus direct service category.
    await page.goto(`${baseUrl}/negocios?g=services&quickFilter=open`, { waitUntil: 'networkidle' });
    assert.equal(new URL(page.url()).searchParams.get('g'), 'services');
    assert.equal(new URL(page.url()).searchParams.get('quickFilter'), 'open');
    await expectNames([fixtureName], 'open + services returns the fixture with a valid all-day schedule');
    await page.reload({ waitUntil: 'networkidle' });
    await expectNames([fixtureName], 'open + services survives reload');
    await page.locator('main article').getByRole('link', { name: fixtureName, exact: true }).click();
    await page.waitForURL(new RegExp(`/negocios/${fixtureId}$`));
    assert.match(await page.locator('main').innerText(), new RegExp(fixtureName));
    assert.equal(await page.locator('a[href^="https://wa.me/"]').count(), 0, 'no WhatsApp link is invented for a phone-only fixture');
    await page.screenshot({ path: 'test/artifacts/candidate-detail-390.png', fullPage: true });

    // Landing CTA reaches the original public registration route without submitting.
    await page.goto(`${baseUrl}/para-negocios`, { waitUntil: 'networkidle' });
    assert.equal(await page.getByRole('link', { name: 'Registrar mi negocio gratis' }).getAttribute('href'), '/registro-negocio?mode=new');
    assert.doesNotMatch(await page.locator('main').innerText(), /Premium|\+150 negocios|activación inmediata|campañas/i);
    await page.getByRole('link', { name: 'Registrar mi negocio gratis' }).click();
    await page.waitForURL(/\/registro-negocio\?mode=new$/);
    assert.equal(new URL(page.url()).searchParams.get('mode'), 'new');
    const registrationText = await page.locator('main').innerText();
    assert.match(registrationText, /Usar este número para mi negocio/);
    assert.match(registrationText, /Este número tiene WhatsApp/);
    assert.doesNotMatch(registrationText, /Para continuar necesitas iniciar sesión/);
    assert.equal(await page.locator('form').count(), 1, 'V2 registration form is rendered for review');
    const reuseOwnerPhone = page.locator('label').filter({ hasText: 'Usar este número para mi negocio' }).locator('input[type="checkbox"]');
    const businessPhoneHasWhatsapp = page.locator('label').filter({ hasText: 'Este número tiene WhatsApp' }).locator('input[type="checkbox"]');
    assert.equal(await reuseOwnerPhone.count(), 1, 'owner-phone reuse toggle exists');
    assert.equal(await businessPhoneHasWhatsapp.count(), 1, 'WhatsApp toggle exists');
    assert.equal(await reuseOwnerPhone.isChecked(), true, 'owner phone reuse toggle matches the public V2 default');
    assert.equal(await businessPhoneHasWhatsapp.isChecked(), true, 'WhatsApp toggle matches the public V2 default');
    await page.getByText('Este número tiene WhatsApp', { exact: true }).scrollIntoViewIfNeeded();
    await page.screenshot({ path: 'test/artifacts/candidate-registration-toggles-390.png' });
    await assertNoOverflow('registration route at 390px');
    await page.screenshot({ path: 'test/artifacts/candidate-registration-390.png', fullPage: true });
    // Desktop viewport: same entry points and a single visible search.
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(`${baseUrl}/`, { waitUntil: 'networkidle' });
    assert.equal(await page.locator('#home-search:visible').count(), 1, 'one visible desktop Home search');
    await page.getByRole('link', { name: /^Servicios/ }).click();
    await page.waitForURL(/g=services/);
    assert.equal(await page.locator('input[placeholder="Buscar negocios..."]:visible').count(), 1, 'one visible desktop directory search');
    await expectNames(['Servicio de prueba sin contacto', fixtureName], 'desktop services category lists both service fixtures');
    await assertNoOverflow('directory at 1280px');
    await page.screenshot({ path: 'test/artifacts/candidate-directory-1280.png', fullPage: true });
    assert.deepEqual(pageErrors, [], 'no browser runtime errors');
    console.log('PASS: 390/1280, Comida+Con entrega=1, direct URL/reload/back/removal, search, Abierto, Services, detail, registration CTA; no external navigation.');
    await context.close();
    await browser.close();
  } finally {
    if (browser) await browser.close().catch(() => undefined);
    await serviceRef.delete().catch(() => undefined);
    await deleteApp(adminApp);
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
