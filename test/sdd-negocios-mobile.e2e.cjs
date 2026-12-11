/* eslint-disable @typescript-eslint/no-require-imports, no-console */
const { chromium } = require('playwright');
const { initializeApp, deleteApp } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const assert = require('node:assert/strict');
const { mkdirSync } = require('node:fs');
const { dirname } = require('node:path');

const projectId = 'demo-yajagon-sdd';
const baseUrl = process.env.TEST_BASE_URL || 'http://127.0.0.1:3108';
const firestoreHost = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080';
const fixtureIds = ['c13ajSPscvsoT66ZSQyp', 'preview-polleria', 'preview-servicio'];

async function main() {
  assert.equal(new URL(baseUrl).hostname, '127.0.0.1', 'browser stays on loopback');
  assert.equal(firestoreHost, '127.0.0.1:8080', 'Firestore writes/reads stay in the local emulator');
  process.env.FIRESTORE_EMULATOR_HOST = firestoreHost;
  process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID = projectId;
  const adminApp = initializeApp({ projectId }, `sdd-directory-${Date.now()}`);
  const db = getFirestore(adminApp);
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
  assert.equal(expectedRecentOrder.length, 3, 'the three known demo businesses are available');

  let browser;
  let externalWhatsAppRequests = 0;
  try {
    browser = await chromium.launch({ headless: true, executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe' });
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await context.route('https://wa.me/**', async (route) => {
      externalWhatsAppRequests += 1;
      await route.abort();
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
    assert.equal(await page.getByRole('heading', { name: 'Negocios en Yajalón' }).count(), 1);
    assert.equal(await page.getByRole('button', { name: 'Abierto ahora' }).count(), 1);
    assert.equal(await page.getByRole('button', { name: 'Con entrega' }).count(), 1);
    assert.equal(await page.getByRole('button', { name: /Mejor valorados|Nuevos/ }).count(), 0, 'sorting is not duplicated in quick filters');
    assert.equal(await countCards(), 3, 'all three published demo fixtures are listed');

    const layout = await page.evaluate(() => {
      const nav = document.querySelector('nav.sticky');
      const heading = document.querySelector('main header');
      const cards = [...document.querySelectorAll('main article')].slice(0, 2);
      return {
        navBottom: nav?.getBoundingClientRect().bottom ?? 0,
        headingTop: heading?.getBoundingClientRect().top ?? 0,
        cards: cards.map((card) => {
          const action = card.querySelector('.dir-whatsapp-action');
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
    assert.ok(layout.cards.every((card) => card.actionBottom <= 844 && card.detailBottom <= 844), 'two cards and their actions fit in the 390x844 first view');
    assert.ok(layout.cards.every((card) => card.sameRow), 'WhatsApp and Ver ficha share a row at 390px');
    console.log('390x844 first view card/action bottoms:', JSON.stringify(layout.cards.map(({ bottom, actionBottom, detailBottom }) => ({
      card: Math.round(bottom),
      whatsapp: Math.round(actionBottom),
      detail: Math.round(detailBottom),
    }))));
    await assertNoOverflow();
    await page.screenshot({ path: 'test/artifacts/negocios-390.png', fullPage: true });

    const whatsappCard = page.locator('article').filter({ hasText: 'Pollería de prueba' }).first();
    assert.equal(await whatsappCard.count(), 1);
    assert.equal(await whatsappCard.evaluate((card) => card.querySelectorAll('a a').length), 0, 'links are not nested');
    assert.notEqual(await whatsappCard.getAttribute('role'), 'button', 'the card is not a button containing links');
    const whatsappHref = await whatsappCard.locator('a[href^="https://wa.me/"]').getAttribute('href');
    assert.match(whatsappHref, /^https:\/\/wa\.me\/52\d{10}$/, 'WhatsApp link uses the existing MX contact normalizer');
    const publicDetailHref = '/negocios/preview-polleria';
    assert.equal(await whatsappCard.locator('a:has(img)').getAttribute('href'), publicDetailHref, 'photo opens the real detail route');
    assert.equal(await whatsappCard.getByRole('link', { name: 'Pollería de prueba', exact: true }).getAttribute('href'), publicDetailHref, 'name opens the real detail route');
    assert.equal(await whatsappCard.locator('a').filter({ hasText: 'Ver ficha' }).getAttribute('href'), publicDetailHref, 'explicit detail action opens the real detail route');

    await whatsappCard.getByRole('link', { name: 'Pollería de prueba', exact: true }).click();
    await page.waitForURL(/\/negocios\/preview-polleria$/);
    assert.match(await page.locator('body').innerText(), /Pollería de prueba/);
    await page.goBack({ waitUntil: 'networkidle' });
    const returnedCard = page.locator('article').filter({ hasText: 'Pollería de prueba' }).first();
    await returnedCard.locator('a:has(img)').click();
    await page.waitForURL(/\/negocios\/preview-polleria$/);
    await page.goBack({ waitUntil: 'networkidle' });

    const noContactCard = page.locator('article').filter({ hasText: 'Servicio de prueba sin contacto' }).first();
    assert.equal(await noContactCard.locator('a[href^="https://wa.me/"]').count(), 0, 'no WhatsApp action is shown without contact data');
    assert.equal(await noContactCard.locator('a').filter({ hasText: 'Ver ficha' }).count(), 1, 'the detail link is the only primary action without WhatsApp');
    assert.match(await noContactCard.locator('a').filter({ hasText: 'Ver ficha' }).getAttribute('class'), /dir-primary-action/);

    const stickyNav = page.locator('nav.sticky');
    await stickyNav.getByRole('button', { name: 'Abierto ahora' }).click();
    await page.waitForURL(/quickFilter=open/);
    assert.equal(await countCards(), 0, 'open filter excludes fixtures with no verifiable hours');
    await page.reload({ waitUntil: 'networkidle' });
    assert.equal(await countCards(), 0, 'open filter and count persist after reload');
    await stickyNav.getByRole('button', { name: /Abierto ahora/ }).click();
    await page.waitForURL((url) => !url.searchParams.has('quickFilter'));
    assert.equal(await countCards(), 3, 'clearing open restores the full list');
    await stickyNav.getByRole('button', { name: 'Con entrega' }).click();
    await page.waitForURL(/quickFilter=delivery/);
    assert.equal(await countCards(), 1, 'delivery filter returns its one matching fixture');
    await page.reload({ waitUntil: 'networkidle' });
    assert.equal(await countCards(), 1, 'delivery filter count persists after reload');
    await stickyNav.getByRole('button', { name: /Con entrega/ }).click();
    await page.waitForURL((url) => !url.searchParams.has('quickFilter'));
    assert.equal(await countCards(), 3, 'clearing delivery restores the full list');

    const defaultNames = (await page.locator('article h3').allTextContents()).map((name) => name.trim());
    const expectedRatingOrder = [...defaultNames].sort((left, right) => (ratingByName.get(right) ?? 0) - (ratingByName.get(left) ?? 0));
    await page.getByRole('button', { name: 'Filtros' }).click();
    const orderSelect = page.locator('select:has(option[value="recent"])');
    await orderSelect.selectOption('rating');
    await page.waitForURL(/o=rating/);
    assert.deepEqual((await page.locator('article h3').allTextContents()).map((name) => name.trim()), expectedRatingOrder, 'Mejor valorados sorts by rating');
    await orderSelect.selectOption('recent');
    await page.waitForURL(/o=recent/);
    const recentNames = await page.locator('article h3').allTextContents();
    assert.deepEqual(recentNames.map((name) => name.trim()), expectedRecentOrder, 'Nuevos sorts by the Firestore createdAt timestamps');
    await page.reload({ waitUntil: 'networkidle' });
    assert.deepEqual((await page.locator('article h3').allTextContents()).map((name) => name.trim()), expectedRecentOrder, 'Nuevos survives reload');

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
    await page.screenshot({ path: 'test/artifacts/negocios-320.png', fullPage: true });

    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(`${baseUrl}/negocios`, { waitUntil: 'networkidle' });
    assert.equal(await page.locator('input[placeholder="Buscar negocios..."]:visible').count(), 1, 'one desktop search');
    await assertNoOverflow();
    await page.screenshot({ path: 'test/artifacts/negocios-1280.png', fullPage: true });
    assert.deepEqual(errors, [], 'no client runtime errors');
    assert.equal(externalWhatsAppRequests, 0, 'the test did not navigate to WhatsApp');
    console.log('PASS: 390/320/1280, sticky search, open/delivery labels, recent order/reload, WhatsApp href without navigation, detail/photo/title links, no-contact fallback, no overflow.');
    await context.close();
  } finally {
    if (browser) await browser.close();
    await deleteApp(adminApp);
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
