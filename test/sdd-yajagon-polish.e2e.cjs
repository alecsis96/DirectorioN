/* eslint-disable @typescript-eslint/no-require-imports, no-console */
const { chromium } = require('playwright');
const { initializeApp, deleteApp } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const assert = require('node:assert/strict');
const { readFileSync, mkdirSync } = require('node:fs');
const { dirname } = require('node:path');

const appUrl = process.env.SDD_APP_URL || 'http://127.0.0.1:3117';
const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || 'demo-yajagon-sdd';
const firestoreHost = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080';
const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST || '127.0.0.1:9099';
const suffix = Date.now().toString();
const openId = 'sdd-polish-preview-open-hours';
const noHoursId = 'sdd-polish-preview-no-hours';
const profilePhotoUrl = 'https://fixture.test/sdd-profile.svg';
const galleryPhotoUrl = 'https://fixture.test/sdd-gallery.svg';

function yajalonWeekdayAndHours() {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Mexico_City',
    weekday: 'long',
  }).format(new Date());
  const dayKey = parts.toLocaleLowerCase('es-MX');
  const scheduleDay = ({
    sunday: 'domingo', monday: 'lunes', tuesday: 'martes', wednesday: 'miercoles',
    thursday: 'jueves', friday: 'viernes', saturday: 'sabado',
  })[parts.toLowerCase()];
  assert.ok(scheduleDay, 'current Yajalón weekday must be recognized');
  return { dayKey, scheduleDay };
}

(async () => {
  assert.equal(new URL(appUrl).hostname, '127.0.0.1', 'browser stays on loopback');
  assert.equal(projectId, 'demo-yajagon-sdd', 'writes are limited to demo project');
  assert.equal(firestoreHost, '127.0.0.1:8080', 'Firestore stays on emulator');
  assert.equal(authHost, '127.0.0.1:9099', 'Auth stays on emulator');
  process.env.FIRESTORE_EMULATOR_HOST = firestoreHost;
  process.env.FIREBASE_AUTH_EMULATOR_HOST = authHost;
  const adminApp = initializeApp({ projectId }, `sdd-yajagon-polish-${suffix}`);
  const db = getFirestore(adminApp);
  let browser;
  const submittedRequests = [];
  const { scheduleDay } = yajalonWeekdayAndHours();
  const openFixture = {
    name: 'ZZ SDD preview Pollería Rosticería con un nombre de negocio extenso',
    category: 'Pollería / Rosticería', categoryId: 'polleria_rosticeria', categoryGroupId: 'food',
    businessStatus: 'published', status: 'published', isActive: true, plan: 'free',
    logoUrl: profilePhotoUrl,
    coverUrl: 'https://fixture.test/must-not-use-cover.svg',
    images: [{ url: galleryPhotoUrl }],
    Facebook: 'https://www.facebook.com/sdd-fixture-verified', facebookPublicVerified: true,
    hours: '', horarios: { [scheduleDay]: { abierto: true, desde: '00:00', hasta: '23:59' } },
    isOpen: 'no', hasEnvio: true, phone: '9999999998', WhatsApp: '9999999999',
    address: 'Calle Sintética 12, Yajalón, Chiapas', colonia: 'Centro',
    lat: 17.1733, lng: -92.3333, createdAt: new Date(),
  };
  const noHoursFixture = {
    name: 'ZZ SDD preview sin horario',
    category: 'Pollería / Rosticería', categoryId: 'polleria_rosticeria', categoryGroupId: 'food',
    businessStatus: 'published', status: 'published', isActive: true, plan: 'free',
    coverUrl: 'data:image/svg+xml,%3Csvg%3Eplaceholder%3C/svg%3E',
    images: [], hours: '', horarios: {}, isOpen: 'si', hasEnvio: false,
    phone: '9999999998', WhatsApp: '9999999999',
    Facebook: 'https://www.facebook.com/sdd-fixture-unverified', facebookPublicVerified: false,
    address: '', colonia: 'Centro', createdAt: new Date(Date.now() - 1000),
  };

  try {
    await db.collection('businesses').doc(openId).set(openFixture);
    await db.collection('businesses').doc(noHoursId).set(noHoursFixture);
    browser = await chromium.launch({ headless: true, executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe' });
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const uploadedPhoto = readFileSync('test/fixtures/business-photo.svg', 'utf8');
    await context.route('https://fixture.test/**', async (route) => {
      if (route.request().url() === profilePhotoUrl || route.request().url() === galleryPhotoUrl) {
        await route.fulfill({ contentType: 'image/svg+xml', body: uploadedPhoto });
        return;
      }
      await route.abort();
    });
    await context.route('https://wa.me/**', async (route) => route.abort());
    await context.route('https://www.facebook.com/**', async (route) => route.abort());
    await context.route('https://maps.googleapis.com/**', async (route) => route.abort());

    const page = await context.newPage();
    const pageErrors = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));
    page.on('request', (request) => {
      if (request.url().includes('/api/reports/create')) submittedRequests.push(request.url());
    });
    mkdirSync(dirname('test/artifacts/sdd-negocios-390.png'), { recursive: true });
    const assertNoOverflow = async () => {
      const sizes = await page.evaluate(() => ({ viewport: innerWidth, page: document.documentElement.scrollWidth }));
      assert.ok(sizes.page <= sizes.viewport, `horizontal overflow ${sizes.page}px > ${sizes.viewport}px`);
    };

    await page.goto(`${appUrl}/negocios?g=food&quickFilter=open&q=sdd&view=map`, { waitUntil: 'domcontentloaded' });
    await page.getByText(openFixture.name, { exact: true }).waitFor();
    await page.waitForFunction(() => new URL(window.location.href).searchParams.get('view') === null);
    const normalizedUrl = new URL(page.url());
    assert.equal(normalizedUrl.searchParams.get('g'), 'food');
    assert.equal(normalizedUrl.searchParams.get('quickFilter'), 'open');
    assert.equal(normalizedUrl.searchParams.get('q'), 'sdd');
    assert.equal(await page.getByRole('button', { name: 'Mapa', exact: true }).count(), 0, 'directory map selector is absent');
    assert.equal(await page.getByRole('button', { name: 'Lista', exact: true }).count(), 0, 'directory list/map selector is absent');
    assert.equal(await page.locator('article').count(), 1, 'open filter only includes valid scheduled business');
    const openCard = page.locator('article').filter({ hasText: openFixture.name });
    assert.equal(await openCard.getByText('Abierto', { exact: true }).count(), 1, 'valid current weekday schedule drives open status despite legacy isOpen=no');
    assert.equal(await openCard.locator('img[data-business-photo]').getAttribute('src'), profilePhotoUrl, 'directory uses the business profile photo, not cover or gallery');
    assert.equal(await openCard.locator('[data-category-meta-icon]').count(), 1, 'category icon has accessible semantics when profile image exists');
    await assertNoOverflow();
    await page.screenshot({ path: 'test/artifacts/sdd-negocios-390.png', fullPage: true });

    await page.getByRole('button', { name: 'Abierto ahora', exact: true }).click();
    await page.waitForFunction(() => new URL(window.location.href).searchParams.get('quickFilter') !== 'open');
    assert.equal(await page.locator('article').count(), 2, 'clearing open filter shows both synthetic records');
    const noHoursCard = page.locator('article').filter({ hasText: noHoursFixture.name });
    assert.equal(await noHoursCard.locator('img[data-business-photo]').count(), 0, 'cover/gallery placeholders are not used as profile photo');
    assert.equal(await noHoursCard.locator('[data-category-fallback]').count(), 1, 'missing profile photo uses category icon');
    assert.equal(await noHoursCard.locator('[data-category-meta-icon]').count(), 0, 'category icon is not repeated when already in fallback');
    assert.equal(await noHoursCard.getByText('Abierto', { exact: true }).count(), 0, 'legacy isOpen=si is ignored when schedule is empty');
    assert.equal(await noHoursCard.getByText('Cerrado', { exact: true }).count(), 0, 'unknown schedule is not shown as closed');
    await page.getByRole('button', { name: 'Abierto ahora', exact: true }).click();
    await page.waitForFunction(() => new URL(window.location.href).searchParams.get('quickFilter') === 'open');
    assert.equal(await page.locator('article').count(), 1, 'open filter agrees with the card status');

    await page.setViewportSize({ width: 360, height: 800 });
    await page.getByRole('button', { name: 'Abierto ahora', exact: true }).click();
    await page.waitForFunction(() => new URL(window.location.href).searchParams.get('quickFilter') !== 'open');
    assert.equal(await page.locator('nav.sticky input[placeholder="Buscar..."]:visible').count(), 1, 'single sticky search remains');
    assert.equal(await page.locator('article').count(), 2);
    await assertNoOverflow();
    await page.screenshot({ path: 'test/artifacts/sdd-negocios-360.png', fullPage: true });
    await page.setViewportSize({ width: 1280, height: 900 });
    assert.equal(await page.locator('nav.sticky input[placeholder="Buscar negocios..."]:visible').count(), 1, 'single desktop search remains');
    await assertNoOverflow();
    assert.equal(await page.getByRole('button', { name: 'Mapa', exact: true }).count(), 0, 'map selector remains absent on desktop');

    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(() => window.scrollTo(0, 160));
    await page.waitForFunction(() => window.scrollY > 0, { timeout: 3000 });
    await page.locator('article').filter({ hasText: openFixture.name }).locator('a.dir-focusable').first().click();
    await page.getByRole('heading', { name: openFixture.name }).waitFor();
    await page.goBack();
    await page.waitForFunction(() => window.location.pathname === '/negocios'
      && new URL(window.location.href).searchParams.get('q') === 'sdd');
    assert.equal(new URL(page.url()).searchParams.get('g'), 'food', 'back preserves category group');
    await page.locator('article').filter({ hasText: openFixture.name }).locator('a.dir-focusable').first().click();
    await page.getByRole('heading', { name: openFixture.name }).waitFor();
    const whatsapp = page.getByRole('link', { name: `Enviar mensaje por WhatsApp a ${openFixture.name}` });
    assert.equal(await whatsapp.count(), 1, 'one WhatsApp primary action');
    assert.match(await whatsapp.getAttribute('href'), /wa\.me\/5299999999/);
    assert.equal(await whatsapp.innerText(), 'Escribir por WhatsApp', 'primary CTA uses the approved clear wording');
    assert.match(await page.locator('[data-detail-hours-status]').innerText(), /^Abierto hasta las /, 'validated schedule is summarized before contact');
    assert.equal(await page.locator('[data-detail-delivery]').innerText(), 'Con envío', 'delivery is shown only for the synthetic business that offers it');
    const practicalStatusBox = await page.locator('[data-detail-hours-status]').boundingBox();
    const whatsappBox = await whatsapp.boundingBox();
    assert.ok(practicalStatusBox && whatsappBox && practicalStatusBox.y < whatsappBox.y, 'hours and delivery information precede the WhatsApp CTA');
    assert.equal(await page.locator('[data-business-profile-photo]').getAttribute('src'), profilePhotoUrl, 'detail uses the business profile image, not its cover/gallery');
    const secondaryActions = [
      page.getByRole('link', { name: `Llamar a ${openFixture.name}` }),
      page.getByRole('button', { name: `Compartir ${openFixture.name}` }),
      page.getByRole('link', { name: `Abrir Facebook de ${openFixture.name}` }),
      page.getByRole('button', { name: `Reportar problema con ${openFixture.name}` }),
    ];
    for (const action of secondaryActions) {
      assert.equal(await action.count(), 1, 'secondary detail action exists');
      const bounds = await action.boundingBox();
      assert.ok(bounds && bounds.width >= 44 && bounds.height >= 44, 'secondary actions have 44px touch targets');
    }
    assert.equal(await page.getByRole('link', { name: `Abrir Facebook de ${openFixture.name}` }).count(), 1, 'verified Facebook link is shown');
    assert.equal(await page.getByRole('button', { name: 'Descripción', exact: true }).count(), 1, 'description anchor chip remains');
    assert.equal(await page.getByRole('button', { name: 'Cómo llegar', exact: true }).count(), 1, 'location anchor chip remains separate from contact link');
    assert.equal(await page.getByRole('button', { name: 'Galería', exact: true }).count(), 1, 'gallery anchor chip remains');
    await page.setViewportSize({ width: 320, height: 740 });
    await assertNoOverflow();
    await page.setViewportSize({ width: 390, height: 844 });
    const openActionsRow = page.locator('[data-detail-actions-row]');
    assert.equal(await openActionsRow.locator('a, button').count(), 4, 'call, verified Facebook, share, report fit in one row');
    assert.deepEqual(
      await openActionsRow.locator('a, button').evaluateAll((items) => items.map((item) => item.getAttribute('aria-label'))),
      [`Llamar a ${openFixture.name}`, `Compartir ${openFixture.name}`, `Abrir Facebook de ${openFixture.name}`, `Reportar problema con ${openFixture.name}`],
      'secondary actions follow the approved DOM order',
    );
    const openActionTops = await openActionsRow.locator('a, button').evaluateAll((items) => items.map((item) => Math.round(item.getBoundingClientRect().top)));
    assert.equal(new Set(openActionTops).size, 1, 'all four secondary actions share one row');
    const reportRequestsBefore = submittedRequests.length;
    await page.getByRole('button', { name: `Reportar problema con ${openFixture.name}` }).click();
    await page.getByText('Reportar Negocio', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Cancelar', exact: true }).click();
    assert.equal(submittedRequests.length, reportRequestsBefore, 'opening and closing report form submits nothing');
    for (const [chip, sectionId] of [
      ['Descripción', 'descripcion-section'], ['Cómo llegar', 'como-llegar-section'], ['Galería', 'galeria-section'],
    ]) {
      await page.getByRole('button', { name: chip, exact: true }).click();
      await page.waitForFunction((id) => {
        const section = document.getElementById(id);
        return section && section.getBoundingClientRect().top < window.innerHeight * 0.8;
      }, sectionId, { timeout: 5000 });
    }
    await page.setViewportSize({ width: 1280, height: 900 });
    await assertNoOverflow();
    const wideRowBounds = await openActionsRow.boundingBox();
    const wideReportBounds = await openActionsRow.getByRole('button', { name: `Reportar problema con ${openFixture.name}` }).boundingBox();
    assert.ok(wideRowBounds && wideReportBounds, 'wide action row and report button are visible');
    assert.ok(Math.abs(wideRowBounds.x + wideRowBounds.width - wideReportBounds.x - wideReportBounds.width) <= 1, 'Reportar sits at the far right on desktop');
    await page.screenshot({ path: 'test/artifacts/sdd-ficha-1280.png', fullPage: true });
    await page.goBack();
    await page.waitForFunction(() => window.location.pathname === '/negocios');
    await page.locator('article').filter({ hasText: noHoursFixture.name }).locator('a.dir-focusable').first().click();
    await page.getByRole('heading', { name: noHoursFixture.name }).waitFor();
    assert.equal(await page.locator('[data-category-fallback]').count(), 1, 'detail uses the category visual when no profile image is available');
    assert.equal(await page.locator('[data-detail-hours-status]').count(), 0, 'missing schedule is not presented as a status');
    assert.equal(await page.locator('[data-detail-delivery]').count(), 0, 'delivery is hidden when the business does not offer it');
    assert.equal(await page.getByRole('link', { name: `Abrir Facebook de ${noHoursFixture.name}` }).count(), 0, 'unverified Facebook link is hidden');
    assert.equal(await page.getByRole('link', { name: `Llamar a ${noHoursFixture.name}` }).count(), 1, 'call action remains when Facebook is hidden');
    assert.equal(await page.getByRole('link', { name: `Enviar mensaje por WhatsApp a ${noHoursFixture.name}` }).count(), 1, 'WhatsApp remains the primary action');
    const noFacebookActionsRow = page.locator('[data-detail-actions-row]');
    assert.equal(await noFacebookActionsRow.locator('a, button').count(), 3, 'no Facebook slot or gap is left in the row');
    assert.deepEqual(
      await noFacebookActionsRow.locator('a, button').evaluateAll((items) => items.map((item) => item.getAttribute('aria-label'))),
      [`Llamar a ${noHoursFixture.name}`, `Compartir ${noHoursFixture.name}`, `Reportar problema con ${noHoursFixture.name}`],
      'unverified Facebook disappears without changing the remaining action order',
    );
    await page.setViewportSize({ width: 320, height: 740 });
    const noFacebookActionTops = await noFacebookActionsRow.locator('a, button').evaluateAll((items) => items.map((item) => Math.round(item.getBoundingClientRect().top)));
    assert.equal(new Set(noFacebookActionTops).size, 1, 'call, share, report remain on one row without Facebook at 320px');
    for (const action of await noFacebookActionsRow.locator('a, button').all()) {
      const bounds = await action.boundingBox();
      assert.ok(bounds && bounds.width >= 44 && bounds.height >= 44, 'actions keep 44px touch targets at 320px');
    }
    await assertNoOverflow();
    await page.screenshot({ path: 'test/artifacts/sdd-ficha-320-no-facebook.png', fullPage: true });
    await page.setViewportSize({ width: 360, height: 780 });
    const noFacebookAt360 = await noFacebookActionsRow.locator('a, button').evaluateAll((items) => items.map((item) => Math.round(item.getBoundingClientRect().top)));
    assert.equal(new Set(noFacebookAt360).size, 1, 'actions also remain on one row at 360px');
    await assertNoOverflow();
    const requestsPage = await context.newPage();
    await requestsPage.goto(`${appUrl}/mis-solicitudes`, { waitUntil: 'domcontentloaded' });
    assert.match(await requestsPage.locator('body').innerText(), /Inicia sesión con la cuenta que usaste/);
    assert.deepEqual(pageErrors, [], 'no browser runtime errors');
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: 'test/artifacts/sdd-ficha-390.png', fullPage: true });
    console.log('PASS loopback demo emulator: map hidden/legacy URL normalized, filters preserved, category fallback, profile photo, valid Yajalón hours vs unknown, open filter, detail action hierarchy/chips/Facebook, no external action or report submission; mobile 360/390 and desktop 1280.');
    await context.close();
  } finally {
    if (browser) await browser.close();
    if (process.env.KEEP_SDD_FIXTURES !== 'true') {
      await Promise.all([
        db.collection('businesses').doc(openId).delete().catch(() => undefined),
        db.collection('businesses').doc(noHoursId).delete().catch(() => undefined),
      ]);
    }
    await deleteApp(adminApp);
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
