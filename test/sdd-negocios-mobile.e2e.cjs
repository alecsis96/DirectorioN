/* eslint-disable @typescript-eslint/no-require-imports, no-console */
const { chromium } = require('playwright');
const { initializeApp, deleteApp } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const assert = require('node:assert/strict');
const { mkdirSync, readFileSync } = require('node:fs');
const { dirname } = require('node:path');

const projectId = 'demo-yajagon-sdd';
const baseUrl = process.env.TEST_BASE_URL || 'http://127.0.0.1:3108';
const firestoreHost = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080';
const visualFixtureIds = ['polish-profile-logo', 'polish-no-photo', 'polish-broken-logo', 'polish-long-title'];
const fixtureIds = ['c13ajSPscvsoT66ZSQyp', 'preview-polleria', 'preview-servicio', ...visualFixtureIds];

async function main() {
  assert.equal(new URL(baseUrl).hostname, '127.0.0.1', 'browser stays on loopback');
  assert.equal(firestoreHost, '127.0.0.1:8080', 'Firestore writes/reads stay in the local emulator');
  process.env.FIRESTORE_EMULATOR_HOST = firestoreHost;
  process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID = projectId;
  const adminApp = initializeApp({ projectId }, `sdd-directory-${Date.now()}`);
  const db = getFirestore(adminApp);
  let browser;
  let externalWhatsAppRequests = 0;
  let failedPhotoRequests = 0;
  try {
    const now = Date.now();
    const photoFixtureUrl = 'https://fixture.test/profile-logo.svg';
    const visualFixtures = [
      {
        id: 'polish-profile-logo',
        data: {
          name: 'zz Test con foto subida', category: 'Restaurante', categoryId: 'restaurantes', categoryGroupId: 'food',
          logoUrl: photoFixtureUrl, coverUrl: 'https://fixture.test/cover-must-not-show.svg', images: [{ url: 'https://fixture.test/gallery-must-not-show.svg' }], businessStatus: 'published',
          Facebook: 'https://www.facebook.com/fixture-profile', facebookPublicVerified: true,
          hours: 'Dom 00:00-23:59; Lun 00:00-23:59; Mar 00:00-23:59; Mie 00:00-23:59; Jue 00:00-23:59; Vie 00:00-23:59; Sab 00:00-23:59', hasEnvio: true,
          address: 'Avenida Segunda Sur Poniente 45, Yajalón, Chiapas', colonia: 'San Martin',
          WhatsApp: '9999999999', plan: 'free', rating: 4.7, isOpen: 'no', createdAt: new Date(now - 1000), isActive: true,
        },
      },
      {
        id: 'polish-no-photo',
        data: {
          name: 'zz Test sin fotografía', category: 'Farmacia', categoryId: 'farmacias', categoryGroupId: 'health',
          coverUrl: 'data:image/svg+xml,%3Csvg%3Eplaceholder%3C/svg%3E', images: [{ url: 'https://fixture.test/gallery-must-not-show.svg' }],
          Facebook: 'https://www.facebook.com/unconfirmed-profile', facebookPublicVerified: false,
          businessStatus: 'published', plan: 'free', rating: 3.8, isOpen: 'no', createdAt: new Date(now - 2000), isActive: true,
        },
      },
      {
        id: 'polish-broken-logo',
        data: {
          name: 'zz Test foto no disponible', category: 'Servicios', categoryId: 'servicios_generales', categoryGroupId: 'services',
          logoUrl: 'https://fixture.test/broken.jpg', images: [{ url: 'https://fixture.test/gallery-must-not-show.svg' }], businessStatus: 'published', plan: 'free', rating: 3.2, isOpen: 'no',
          Facebook: 'https://example.test/not-facebook', facebookPublicVerified: true,
          createdAt: new Date(now - 3000), isActive: true,
        },
      },
      {
        id: 'polish-long-title',
        data: {
          name: 'zz Tienda de ropa y accesorios con un nombre intencionalmente muy largo para revisar el ajuste',
          category: 'Ropa y Boutique', categoryId: 'tienda_ropa', categoryGroupId: 'commerce', businessStatus: 'published',
          plan: 'free', rating: 4.1, isOpen: 'no', createdAt: new Date(now - 4000), isActive: true,
        },
      },
    ];
    await Promise.all(visualFixtures.map(({ id, data }) => db.collection('businesses').doc(id).set(data)));
    const docs = await Promise.all(fixtureIds.map((id) => db.collection('businesses').doc(id).get()));
    const expectedRecentOrder = docs
      .filter((doc) => doc.exists && doc.data()?.businessStatus === 'published')
      .map((doc) => ({
        name: doc.data().name,
        createdAt: doc.data().createdAt?.toMillis?.() ?? 0,
      }))
      .sort((left, right) => right.createdAt - left.createdAt || left.name.localeCompare(right.name, 'es'))
      .map((doc) => doc.name);
    const ratingByName = new Map(docs.filter((doc) => doc.exists).map((doc) => [doc.data().name, doc.data().rating ?? 0]));
    assert.equal(expectedRecentOrder.length, 7, 'three baseline and four synthetic demo businesses are available');

    browser = await chromium.launch({ headless: true, executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe' });
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await context.route('https://wa.me/**', async (route) => {
      externalWhatsAppRequests += 1;
      await route.abort();
    });
    const uploadedPhotoFixture = readFileSync('test/fixtures/business-photo.svg', 'utf8');
    await context.route(photoFixtureUrl, (route) => route.fulfill({ contentType: 'image/svg+xml', body: uploadedPhotoFixture }));
    await context.route('https://fixture.test/broken.jpg', (route) => {
      failedPhotoRequests += 1;
      return route.fulfill({ status: 404, contentType: 'image/jpeg', body: '' });
    });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));

    const countCards = () => page.locator('article').count();
    const assertNoOverflow = async () => {
      const sizes = await page.evaluate(() => ({ viewport: innerWidth, page: document.documentElement.scrollWidth }));
      assert.ok(sizes.page <= sizes.viewport, `horizontal overflow ${sizes.page}px > ${sizes.viewport}px`);
    };

    mkdirSync(dirname('test/artifacts/negocios-390.png'), { recursive: true });
    await page.goto(`${baseUrl}/negocios`, { waitUntil: 'networkidle' });
    assert.equal(await page.locator('nav.sticky input[placeholder="Buscar..."]:visible').count(), 1, 'one visible search in the sticky app bar');
    assert.equal(await page.getByRole('heading', { name: 'Negocios en Yajalón' }).count(), 1, 'semantic H1 remains available');
    assert.equal(await page.getByRole('combobox', { name: 'Ordenar negocios' }).count(), 1, 'one real order control in the result header');
    assert.equal(await page.locator('main header.rounded-xl').count(), 0, 'no repeated title card');
    assert.equal(await page.getByRole('button', { name: 'Abierto ahora' }).count(), 1);
    assert.equal(await page.getByRole('button', { name: 'Con entrega' }).count(), 1);
    assert.equal(await page.getByRole('button', { name: /Mejor valorados|Nuevos/ }).count(), 0, 'sorting is not duplicated in quick filters');
    assert.equal(await countCards(), 7, 'published base and synthetic fixtures are listed');
    const firstCard = page.locator('article').first();
    const favoriteButton = firstCard.getByRole('button', { name: 'Agregar a favoritos' });
    const favoriteBounds = await favoriteButton.boundingBox();
    assert.ok(favoriteBounds && favoriteBounds.width >= 44 && favoriteBounds.height >= 44, 'favorite hit target is at least 44x44px');
    await firstCard.locator('div.relative.overflow-hidden > a').focus();
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    assert.equal(await favoriteButton.evaluate((button) => document.activeElement === button && button.matches(':focus-visible')), true, 'favorite button has visible keyboard focus in the card order');

    const layout = await page.evaluate(() => {
      const nav = document.querySelector('nav.sticky');
      const heading = document.querySelector('main header');
      const cards = [...document.querySelectorAll('main article')].slice(0, 2);
      return {
        navBottom: nav?.getBoundingClientRect().bottom ?? 0,
        headingTop: heading?.getBoundingClientRect().top ?? 0,
        cards: cards.map((card) => {
          const whatsapp = card.querySelector('.dir-whatsapp-action');
          const action = whatsapp || card.querySelector('.dir-primary-action');
          const detail = [...card.querySelectorAll('a')].find((link) => link.textContent?.includes('Ver ficha'));
          const actionBox = action?.getBoundingClientRect();
          const detailBox = detail?.getBoundingClientRect();
          return {
            top: card.getBoundingClientRect().top,
            bottom: card.getBoundingClientRect().bottom,
            actionBottom: actionBox?.bottom ?? 0,
            detailBottom: detailBox?.bottom ?? 0,
            sameRow: Boolean(actionBox && detailBox && Math.abs(actionBox.y - detailBox.y) < 2),
          };
        }),
      };
    });
    assert.ok(layout.headingTop >= layout.navBottom, 'listing content starts below the app bar');
    assert.equal(layout.cards.length, 2, 'at least two cards are rendered');
    console.log('first-view card actions:', JSON.stringify(layout.cards));
    assert.ok(layout.cards.every((card) => card.actionBottom <= 844 && card.detailBottom <= 844), 'two cards and their actions fit in the 390x844 first view');
    assert.ok(layout.cards.filter((card) => card.actionBottom > 0 && card.detailBottom > 0).every((card) => card.sameRow), 'paired actions share a row when the card has WhatsApp');
    console.log('390x844 first view card/action bottoms:', JSON.stringify(layout.cards.map(({ bottom, actionBottom, detailBottom }) => ({
      card: Math.round(bottom),
      whatsapp: Math.round(actionBottom),
      detail: Math.round(detailBottom),
    }))));
    await assertNoOverflow();
    await page.screenshot({ path: 'test/artifacts/negocios-390.png' });

    const photoCard = page.locator('article').filter({ hasText: 'zz Test con foto subida' }).first();
    await photoCard.locator('img[data-business-photo="uploaded"]').waitFor({ state: 'visible' });
    assert.equal(await photoCard.locator('img').getAttribute('src'), photoFixtureUrl, 'business-selected profile logo is used instead of cover/gallery');
    assert.ok(await photoCard.locator('img').evaluate((img) => img.naturalWidth > 0), 'the local photo fixture rendered in Chromium');
    assert.equal(await photoCard.getByText('Abierto', { exact: true }).count(), 1, 'valid hours produce a real open status using Yajalón time');
    assert.equal(await photoCard.getByText('Envío', { exact: true }).count(), 1, 'delivery appears when the business explicitly offers it');
    const photoActions = await photoCard.evaluate((card) => {
      const whatsapp = card.querySelector('.dir-whatsapp-action')?.getBoundingClientRect();
      const detail = [...card.querySelectorAll('a')].find((link) => link.textContent?.includes('Ver ficha'))?.getBoundingClientRect();
      return { whatsappY: whatsapp?.y ?? 0, detailY: detail?.y ?? 0, whatsappHref: card.querySelector('.dir-whatsapp-action')?.getAttribute('href') ?? '' };
    });
    assert.match(photoActions.whatsappHref, /^https:\/\/wa\.me\/52\d{10}$/);
    assert.ok(Math.abs(photoActions.whatsappY - photoActions.detailY) < 2, 'WhatsApp and Ver ficha remain distinct and align in one row when available');

    const noPhotoCard = page.locator('article').filter({ hasText: 'zz Test sin fotografía' }).first();
    assert.equal(await noPhotoCard.locator('img').count(), 0, 'a logo and system placeholder are not presented as a business photo');
    assert.equal(await noPhotoCard.getByText('Abierto', { exact: true }).count(), 0, 'business without hours has no invented open state');
    assert.equal(await noPhotoCard.locator('[data-category-icon="farmacias"]').count(), 1, 'pharmacy fallback uses its category icon');
    const brokenPhotoCard = page.locator('article').filter({ hasText: 'zz Test foto no disponible' }).first();
    await brokenPhotoCard.locator('[data-category-icon="servicios_generales"]').waitFor({ state: 'visible', timeout: 5000 });
    assert.ok(failedPhotoRequests >= 1, 'the failed photo fixture was intercepted locally and never fetched externally');
    assert.equal(await brokenPhotoCard.locator('img').count(), 0, 'broken photo is replaced by the category fallback');
    const longTitleCard = page.locator('article').filter({ hasText: 'zz Tienda de ropa y accesorios' }).first();
    assert.equal(await longTitleCard.locator('[data-category-icon="tienda_ropa"]').count(), 1, 'commerce fixture has its own category fallback');
    assert.equal(await longTitleCard.evaluate((card) => card.scrollWidth <= card.clientWidth), true, 'long business name does not overflow the card');
    assert.match(await page.locator('main header').innerText(), /7 resultados/);
    await page.goto(`${baseUrl}/negocios?q=pollo`, { waitUntil: 'domcontentloaded' });
    await page.locator('main header').getByText(/resultados? para “pollo”/).waitFor({ state: 'visible' });
    assert.match(await page.locator('main header').innerText(), /\d+ resultados? para “pollo”/);
    await page.goto(`${baseUrl}/negocios`, { waitUntil: 'domcontentloaded' });

    const whatsappCard = page.locator('article').filter({ hasText: 'Pollería de prueba' }).first();
    assert.equal(await whatsappCard.count(), 1);
    assert.equal(await whatsappCard.evaluate((card) => card.querySelectorAll('a a').length), 0, 'links are not nested');
    assert.notEqual(await whatsappCard.getAttribute('role'), 'button', 'the card is not a button containing links');
    const whatsappHref = await whatsappCard.locator('a[href^="https://wa.me/"]').getAttribute('href');
    assert.match(whatsappHref, /^https:\/\/wa\.me\/52\d{10}$/, 'WhatsApp link uses the existing MX contact normalizer');
    const publicDetailHref = '/negocios/preview-polleria';
    const mediaLink = whatsappCard.locator('div.relative.overflow-hidden > a');
    assert.equal(await mediaLink.getAttribute('href'), publicDetailHref, 'uploaded photo or category fallback opens the real detail route');
    assert.equal(await whatsappCard.getByRole('link', { name: 'Pollería de prueba', exact: true }).getAttribute('href'), publicDetailHref, 'name opens the real detail route');
    assert.equal(await whatsappCard.locator('a').filter({ hasText: 'Ver ficha' }).getAttribute('href'), publicDetailHref, 'explicit detail action opens the real detail route');
    assert.equal(await whatsappCard.getByRole('link', { name: /Enviar mensaje por WhatsApp/ }).getAttribute('target'), '_blank', 'WhatsApp remains a separate explicit link');

    await whatsappCard.getByRole('link', { name: 'Pollería de prueba', exact: true }).click();
    await page.waitForURL(/\/negocios\/preview-polleria$/);
    assert.match(await page.locator('body').innerText(), /Pollería de prueba/);
    assert.equal(await page.getByRole('button', { name: 'Volver a negocios' }).count(), 1, 'detail has an explicit back control');
    assert.equal(await page.getByRole('link', { name: /Abrir Facebook/ }).count(), 0, 'unverified Facebook URL is hidden');
    assert.equal(await page.locator('text=Negocio registrado').count(), 0, 'no false verified badge is shown');
    const shareButton = page.getByRole('button', { name: 'Compartir Pollería de prueba' });
    const shareBox = await shareButton.boundingBox();
    assert.ok(shareBox && shareBox.width >= 44 && shareBox.height >= 44, 'icon-only share control has an accessible touch target');
    assert.equal(await page.locator('a[href="#"]').count(), 0, 'the detail does not present empty map destinations as links');
    await page.screenshot({ path: 'test/artifacts/ficha-390.png', fullPage: false });
    await page.goBack({ waitUntil: 'domcontentloaded' });
    const returnedCard = page.locator('article').filter({ hasText: 'Pollería de prueba' }).first();
    await returnedCard.locator('div.relative.overflow-hidden > a').click();
    await page.waitForURL(/\/negocios\/preview-polleria$/);
    await page.goBack({ waitUntil: 'domcontentloaded' });

    await page.goto(`${baseUrl}/negocios?g=food`, { waitUntil: 'networkidle' });
    const returnUrl = page.url();
    await page.evaluate(() => window.scrollTo(0, 500));
    await page.waitForTimeout(100);
    const beforeReturnScroll = await page.evaluate(() => window.scrollY);
    const returnCard = page.locator('article').filter({ hasText: 'Pollería de prueba' }).first();
    await returnCard.getByRole('link', { name: 'Pollería de prueba', exact: true }).click();
    await page.waitForURL(/\/negocios\/preview-polleria$/);
    await page.getByRole('button', { name: 'Volver a negocios' }).click();
    await page.waitForURL(/\/negocios\?g=food$/);
    await page.waitForTimeout(150);
    assert.equal(page.url(), returnUrl, 'detail back restores the exact category/filter URL');
    const afterReturnScroll = await page.evaluate(() => window.scrollY);
    assert.ok(Math.abs(afterReturnScroll - beforeReturnScroll) < 4, 'detail back restores directory scroll position');

    const approvedFacebookCard = page.locator('article').filter({ hasText: 'zz Test con foto subida' }).first();
    await approvedFacebookCard.getByRole('link', { name: 'zz Test con foto subida', exact: true }).click();
    await page.waitForURL(/\/negocios\/polish-profile-logo$/);
    const backControl = page.getByRole('button', { name: 'Volver a negocios' });
    await page.keyboard.press('Tab');
    assert.equal(await backControl.evaluate((button) => document.activeElement === button && button.matches(':focus-visible')), true, 'detail back action receives visible keyboard focus');
    const detailWhatsApp = page.getByRole('link', { name: 'Enviar mensaje por WhatsApp a zz Test con foto subida' });
    assert.match(await detailWhatsApp.getAttribute('href'), /^https:\/\/wa\.me\/529999999999$/);
    assert.equal(await detailWhatsApp.getAttribute('target'), '_blank', 'detail WhatsApp remains a separate link');
    const facebookLink = page.getByRole('link', { name: 'Abrir Facebook de zz Test con foto subida' });
    assert.equal(await facebookLink.getAttribute('href'), 'https://www.facebook.com/fixture-profile', 'approved synthetic Facebook page is visible with its validated origin');
    const directionsLink = page.getByRole('link', { name: 'Cómo llegar a zz Test con foto subida' });
    assert.match(await directionsLink.getAttribute('href'), /^https:\/\/www\.google\.com\/maps\/search/);
    assert.equal(await page.locator('a[href^="https://www.google.com/maps"]').count(), 1, 'only one external Google Maps destination is offered');
    await page.screenshot({ path: 'test/artifacts/ficha-profile-390.png', fullPage: false });
    assert.equal(await page.locator('a[href^="https://example.test"]').count(), 0, 'a non-Facebook URL stays hidden even if the fixture flag is true');
    assert.equal(externalWhatsAppRequests, 0, 'no WhatsApp link was opened');
    await page.getByRole('button', { name: 'Volver a negocios' }).click();
    await page.waitForURL(/\/negocios\?g=food$/);
    await page.goto(`${baseUrl}/negocios`, { waitUntil: 'networkidle' });
    const noContactCard = page.locator('article').filter({ hasText: 'Servicio de prueba sin contacto' }).first();
    assert.equal(await noContactCard.locator('a[href^="https://wa.me/"]').count(), 0, 'no WhatsApp action is shown without contact data');
    assert.equal(await noContactCard.locator('a').filter({ hasText: 'Ver ficha' }).count(), 1, 'the detail link is the only primary action without WhatsApp');
    assert.match(await noContactCard.locator('a').filter({ hasText: 'Ver ficha' }).getAttribute('class'), /dir-primary-action/);

    const stickyNav = page.locator('nav.sticky');
    await stickyNav.getByRole('button', { name: 'Abierto ahora' }).click();
    await page.waitForURL(/quickFilter=open/);
    await page.locator('main header').getByRole('button', { name: /Abierto ahora/ }).waitFor({ state: 'visible' });
    const openResultCount = await countCards();
    assert.ok(openResultCount < 7, 'open filter excludes synthetic fixtures with no published hours');
    await page.reload({ waitUntil: 'networkidle' });
    assert.equal(await countCards(), openResultCount, 'open filter and its result count persist after reload');
    await stickyNav.getByRole('button', { name: /Abierto ahora/ }).click();
    await page.waitForURL((url) => !url.searchParams.has('quickFilter'));
    assert.equal(await countCards(), 7, 'clearing open restores the full list');
    await stickyNav.getByRole('button', { name: 'Con entrega' }).click();
    await page.waitForURL(/quickFilter=delivery/);
    await page.locator('main header').getByRole('button', { name: /Con entrega/ }).waitFor({ state: 'visible' });
    assert.equal(await countCards(), 2, 'delivery filter returns only the two synthetic businesses that offer delivery');
    await page.reload({ waitUntil: 'networkidle' });
    assert.equal(await countCards(), 2, 'delivery filter count persists after reload');
    await stickyNav.getByRole('button', { name: /Con entrega/ }).click();
    await page.waitForURL((url) => !url.searchParams.has('quickFilter'));
    assert.equal(await countCards(), 7, 'clearing delivery restores the full list');

    const defaultNames = (await page.locator('article h3').allTextContents()).map((name) => name.trim());
    const expectedRatingOrder = [...defaultNames].sort((left, right) => (ratingByName.get(right) ?? 0) - (ratingByName.get(left) ?? 0));
    const orderSelect = page.getByRole('combobox', { name: 'Ordenar negocios' });
    await orderSelect.selectOption('rating');
    await page.waitForURL(/o=rating/);
    assert.deepEqual((await page.locator('article h3').allTextContents()).map((name) => name.trim()), expectedRatingOrder, 'Mejor valorados sorts by rating');
    await orderSelect.selectOption('recent');
    await page.waitForURL(/o=recent/);
    const recentNames = await page.locator('article h3').allTextContents();
    assert.deepEqual(recentNames.map((name) => name.trim()), expectedRecentOrder, 'Nuevos sorts by the Firestore createdAt timestamps');
    await page.reload({ waitUntil: 'networkidle' });
    assert.deepEqual((await page.locator('article h3').allTextContents()).map((name) => name.trim()), expectedRecentOrder, 'Nuevos survives reload');

    await page.setViewportSize({ width: 360, height: 844 });
    await page.goto(`${baseUrl}/negocios`, { waitUntil: 'networkidle' });
    assert.equal(await page.locator('nav.sticky input[placeholder="Buscar..."]:visible').count(), 1);
    await assertNoOverflow();
    assert.ok(await page.locator('article').count() >= 2, 'directory cards are visible at 360px');

    await page.setViewportSize({ width: 320, height: 844 });
    await page.goto(`${baseUrl}/negocios`, { waitUntil: 'networkidle' });
    assert.equal(await page.locator('nav.sticky input[placeholder="Buscar..."]:visible').count(), 1);
    await assertNoOverflow();
    const filterRow = page.locator('nav.sticky div.overflow-x-auto');
    const [rowBox, narrowDelivery] = await Promise.all([
      filterRow.boundingBox(),
      page.locator('nav.sticky').getByRole('button', { name: 'Con entrega' }).boundingBox(),
    ]);
    assert.ok(rowBox && narrowDelivery && narrowDelivery.x + narrowDelivery.width <= rowBox.x + rowBox.width, 'Con entrega remains fully visible inside the row at 320px');
    assert.equal(await filterRow.evaluate((row) => row.scrollWidth <= row.clientWidth), true, 'quick filters fit without horizontal clipping at 320px');
    assert.ok(narrowDelivery.height >= 40, 'quick filter keeps a usable touch target at narrow width');
    const narrowCard = page.locator('article').filter({ hasText: 'Pollería de prueba' }).first();
    assert.ok((await narrowCard.getByRole('link', { name: 'Enviar mensaje por WhatsApp a Pollería de prueba' }).boundingBox())?.height >= 44);
    assert.ok((await narrowCard.locator('a').filter({ hasText: 'Ver ficha' }).boundingBox())?.height >= 44);
    await page.screenshot({ path: 'test/artifacts/negocios-320.png' });

    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(`${baseUrl}/negocios`, { waitUntil: 'networkidle' });
    assert.equal(await page.locator('input[placeholder="Buscar negocios..."]:visible').count(), 1, 'one desktop search');
    await assertNoOverflow();
    await page.screenshot({ path: 'test/artifacts/negocios-1280.png' });
    await page.goto(`${baseUrl}/registro-negocio?mode=new`, { waitUntil: 'networkidle' });
    const registrationText = await page.locator('body').innerText();
    assert.match(registrationText, /Usar este número para mi negocio/, 'V2 keeps the public phone-reuse option');
    assert.match(registrationText, /Este número tiene WhatsApp/, 'V2 keeps the WhatsApp consent option');
    assert.equal(await page.getByLabel('Teléfono').count(), 1, 'public registration starts without forcing Google sign-in');
    assert.doesNotMatch(registrationText, /Para continuar necesitas iniciar sesión/);
    assert.deepEqual(errors, [], 'no client runtime errors');
    assert.equal(externalWhatsAppRequests, 0, 'the test did not navigate to WhatsApp');
    console.log('PASS: 390/360/320/1280, list/details, image/status/delivery, back/filter/scroll, registration V2 fields without submission, no overflow.');
    await context.close();
  } finally {
    if (browser) await browser.close();
    await Promise.all(visualFixtureIds.map((id) => db.collection('businesses').doc(id).delete().catch(() => undefined)));
    await deleteApp(adminApp);
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
