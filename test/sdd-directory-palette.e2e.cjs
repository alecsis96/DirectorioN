/* eslint-disable @typescript-eslint/no-require-imports, no-console */
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { mkdirSync } = require('node:fs');
const { dirname } = require('node:path');

const baseUrl = process.env.TEST_BASE_URL || 'http://127.0.0.1:3105';
const fixtures = ['Pollería smoke de prueba', 'Pollería de prueba', 'Servicio de prueba sin contacto'];

function luminance(color) {
  const normalized = color.startsWith('#')
    ? `rgb(${color.slice(1).match(/../g).map((channel) => parseInt(channel, 16)).join(',')})`
    : color;
  const channels = normalized.match(/[\d.]+/g).slice(0, 3).map(Number).map((channel) => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}

function contrast(first, second) {
  const values = [luminance(first), luminance(second)].sort((a, b) => b - a);
  return (values[0] + 0.05) / (values[1] + 0.05);
}

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe' });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  const countFixtures = async () => {
    const body = await page.locator('body').innerText();
    return fixtures.filter((fixture) => body.includes(fixture)).length;
  };
  const assertNoHorizontalOverflow = async () => {
    const widths = await page.evaluate(() => ({ document: document.documentElement.scrollWidth, viewport: window.innerWidth }));
    assert.ok(widths.document <= widths.viewport, `horizontal overflow: ${widths.document}px > ${widths.viewport}px`);
  };

  try {
    mkdirSync(dirname('test/artifacts/directory-home-390.png'), { recursive: true });
    await page.goto(`${baseUrl}/`, { waitUntil: 'networkidle' });
    assert.equal(await page.locator('#home-search:visible').count(), 1, 'single Home search at 390px');
    assert.equal(await page.locator('input[placeholder="Buscar..."]:visible').count(), 0, 'no competing navigation search on Home');
    for (const category of ['Comida', 'Servicios', 'Ver todas']) {
      assert.equal(await page.getByRole('link', { name: new RegExp(category) }).count(), 1, `${category} link visible`);
    }
    await assertNoHorizontalOverflow();
    await page.screenshot({ path: 'test/artifacts/directory-home-390.png', fullPage: true });

    const palette = await page.evaluate(() => {
      const scope = document.querySelector('.directory-palette');
      const homeSearchButton = document.querySelector('#home-search')?.closest('form')?.querySelector('button');
      const navCurrent = [...document.querySelectorAll('nav.sticky a[href="/"]')].at(-1);
      const openShortcut = [...document.querySelectorAll('a')].find((link) => link.textContent?.includes('Abierto ahora'));
      return {
        navy: getComputedStyle(scope).getPropertyValue('--directory-navy').trim(),
        orange: getComputedStyle(scope).getPropertyValue('--directory-orange').trim(),
        green: getComputedStyle(scope).getPropertyValue('--directory-green').trim(),
        primaryBackground: homeSearchButton ? getComputedStyle(homeSearchButton).backgroundColor : '',
        currentBackground: navCurrent ? getComputedStyle(navCurrent).backgroundColor : '',
        openText: openShortcut ? getComputedStyle(openShortcut).color : '',
        openBackground: openShortcut ? getComputedStyle(openShortcut).backgroundColor : '',
        focusedBorder: (() => {
          const control = document.querySelector('#home-search')?.parentElement;
          document.querySelector('#home-search')?.focus();
          return control ? getComputedStyle(control).borderColor : '';
        })(),
      };
    });
    const white = 'rgb(255, 255, 255)';
    const greenSoft = 'rgb(240, 253, 244)';
    assert.ok(contrast(palette.orange, white) >= 4.5, 'primary orange meets 4.5:1 with white');
    assert.ok(contrast(palette.navy, white) >= 4.5, 'navy meets 4.5:1 with white');
    assert.ok(contrast(palette.green, white) >= 4.5, 'WhatsApp/open green meets 4.5:1 with white');
    assert.ok(contrast(palette.openText, greenSoft) >= 4.5, 'open shortcut green text meets 4.5:1 with its pale surface');
    assert.equal(palette.primaryBackground, 'rgb(154, 52, 18)', 'primary action uses the scoped orange token');
    assert.equal(palette.currentBackground, 'rgb(23, 50, 77)', 'current navigation uses navy');
    assert.equal(palette.focusedBorder, 'rgb(23, 50, 77)', 'search focus uses navy');

    await page.locator('#home-search').blur();
    await page.getByRole('link', { name: 'Comida' }).click();
    await page.waitForURL(/g=food/);
    assert.equal(await countFixtures(), 2, 'food group still returns 2 demo businesses');
    await page.reload({ waitUntil: 'networkidle' });
    assert.equal(new URL(page.url()).searchParams.get('g'), 'food');
    assert.equal(await countFixtures(), 2, 'food count remains 2 after reload');
    await page.goBack({ waitUntil: 'networkidle' });
    assert.equal(new URL(page.url()).pathname, '/', 'Back returns to Home');

    await page.getByRole('link', { name: 'Abierto ahora' }).click();
    await page.waitForURL(/quickFilter=open/);
    await page.reload({ waitUntil: 'networkidle' });
    assert.equal(new URL(page.url()).searchParams.get('quickFilter'), 'open', 'open filter persists after reload');
    await page.goto(`${baseUrl}/`, { waitUntil: 'networkidle' });
    await page.getByRole('link', { name: 'Con entrega' }).click();
    await page.waitForURL(/quickFilter=delivery/);
    assert.equal(await countFixtures(), 1, 'delivery filter returns the one demo business marked hasEnvio');
    await page.reload({ waitUntil: 'networkidle' });
    assert.equal(new URL(page.url()).searchParams.get('quickFilter'), 'delivery', 'delivery filter persists after reload');
    assert.equal(await countFixtures(), 1, 'delivery result remains after reload');

    const deliverySearch = page.locator('input[placeholder="Buscar..."]:visible');
    assert.equal(await deliverySearch.count(), 1, 'single directory search at 390px');
    const deliveryChip = page.locator('nav.sticky').getByRole('button', { name: /Con entrega/ });
    assert.equal(await deliveryChip.count(), 1, 'delivery filter is available in mobile navigation');
    const deliveryColor = await deliveryChip.evaluate((el) => getComputedStyle(el).backgroundColor);
    assert.equal(deliveryColor, 'rgb(23, 50, 77)', 'delivery selection is navy, not a primary orange action');
    await assertNoHorizontalOverflow();
    await page.screenshot({ path: 'test/artifacts/directory-results-390.png', fullPage: true });

    await page.goto(`${baseUrl}/negocios?g=services`, { waitUntil: 'networkidle' });
    const directorySearch = page.locator('input[placeholder="Buscar..."]:visible');
    assert.equal(await directorySearch.count(), 1, 'single directory search at 390px');
    await directorySearch.fill('Servicio de prueba');
    await page.waitForURL(/q=Servicio/);
    assert.equal(await countFixtures(), 1, 'directory search returns one service fixture');
    await directorySearch.fill('');
    await page.waitForTimeout(700);
    await page.getByRole('button', { name: 'Limpiar filtros' }).click();
    await page.waitForTimeout(500);
    assert.equal(new URL(page.url()).searchParams.has('quickFilter'), false, 'no quick filter remains after search reset');
    assert.equal(await countFixtures(), 3, 'clear restores all three fixtures');

    await page.goto(`${baseUrl}/`, { waitUntil: 'networkidle' });
    await page.setViewportSize({ width: 1280, height: 900 });
    assert.equal(await page.locator('#home-search:visible').count(), 1, 'single Home search at 1280px');
    await page.screenshot({ path: 'test/artifacts/directory-home-1280.png', fullPage: true });
    await page.getByRole('link', { name: 'Servicios' }).click();
    await page.waitForURL(/g=services/);
    assert.equal(await countFixtures(), 1, 'services category still returns its one demo business');
    assert.equal(await page.locator('input[placeholder="Buscar negocios..."]:visible').count(), 1, 'single directory search at 1280px');
    const locationButton = page.locator('.dir-location-control > button');
    assert.equal(await locationButton.evaluate((el) => getComputedStyle(el).color), 'rgb(23, 50, 77)', 'directory location control uses navy, reserving green for open and WhatsApp');
    await assertNoHorizontalOverflow();
    await page.screenshot({ path: 'test/artifacts/directory-results-1280.png', fullPage: true });
    assert.deepEqual(pageErrors, [], 'no browser runtime errors');
    console.log('PASS 390/1280: contrast, focus, no overflow, one search per route, food=2, services=1, delivery=1, reload/back/search/clear.');
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
