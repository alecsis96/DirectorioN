/* eslint-disable @typescript-eslint/no-require-imports, no-console */
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { mkdirSync } = require('node:fs');
const { dirname } = require('node:path');

const baseUrl = process.env.TEST_BASE_URL || 'http://127.0.0.1:3110';

function contrastRatio(foreground, background) {
  const luminance = (color) => {
    const channels = color.match(/\d+/g).slice(0, 3).map(Number).map((value) => {
      const srgb = value / 255;
      return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
    });
    return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
  };
  const values = [luminance(foreground), luminance(background)].sort((left, right) => right - left);
  return (values[0] + 0.05) / (values[1] + 0.05);
}

async function verifyLayout(page, width, label) {
  await page.setViewportSize({ width, height: 844 });
  await page.goto(`${baseUrl}/para-negocios`, { waitUntil: 'domcontentloaded' });
  const layout = await page.evaluate(() => {
    const root = document.documentElement;
    const cta = document.querySelector('a[href="/registro-negocio?mode=new"]');
    const ctaBox = cta?.getBoundingClientRect();
    const ctaStyle = cta ? getComputedStyle(cta) : null;
    return {
      viewport: innerWidth,
      scrollWidth: root.scrollWidth,
      ctaTop: ctaBox?.top ?? Number.POSITIVE_INFINITY,
      ctaBottom: ctaBox?.bottom ?? Number.POSITIVE_INFINITY,
      ctaColor: ctaStyle?.color ?? '',
      ctaBackground: ctaStyle?.backgroundColor ?? '',
    };
  });

  assert.equal(layout.scrollWidth, width, `${label}: no horizontal overflow`);
  assert.ok(layout.ctaBottom < 844, `${label}: primary CTA stays in the first view`);
  assert.equal(layout.ctaColor, 'rgb(255, 255, 255)', `${label}: CTA text is high contrast`);
  assert.equal(layout.ctaBackground, 'rgb(154, 52, 18)', `${label}: terracotta primary action token is applied`);
  assert.ok(contrastRatio(layout.ctaColor, layout.ctaBackground) >= 4.5, `${label}: primary text meets 4.5:1 contrast`);
  assert.equal(await page.getByRole('heading', { level: 1, name: 'Registra tu negocio gratis en YajaGon' }).count(), 1);
  assert.equal(await page.getByRole('link', { name: 'Registrar mi negocio gratis' }).getAttribute('href'), '/registro-negocio?mode=new');
  assert.equal(await page.getByRole('link', { name: 'Consultar mi solicitud' }).getAttribute('href'), '/mis-solicitudes');
  assert.equal(await page.getByRole('link', { name: 'Registrar mi negocio gratis' }).count(), 1, 'one primary register CTA');
  assert.equal(await page.locator('main ol > li').count(), 3, 'three accurate workflow steps');
  const pageText = await page.locator('main').innerText();
  assert.equal(/premium|\+150|activación inmediata|campañas|más visibilidad/i.test(pageText), false, 'no unsupported plan or instant-activation pitch');
  assert.match(pageText, /No necesitas tarjeta ni pagar mensualidad/);

  return layout;
}

async function main() {
  assert.equal(new URL(baseUrl).hostname, '127.0.0.1', 'browser stays on loopback');
  let browser;
  try {
    browser = await chromium.launch({ headless: true, executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe' });

    const noScriptContext = await browser.newContext({ viewport: { width: 390, height: 844 }, javaScriptEnabled: false });
    const noScriptPage = await noScriptContext.newPage();
    await noScriptPage.goto(`${baseUrl}/para-negocios`, { waitUntil: 'domcontentloaded' });
    assert.match(await noScriptPage.locator('body').innerText(), /Registra tu negocio gratis en YajaGon/);
    assert.equal(await noScriptPage.getByRole('link', { name: 'Registrar mi negocio gratis' }).getAttribute('href'), '/registro-negocio?mode=new');
    assert.equal(await noScriptPage.getByRole('link', { name: 'Consultar mi solicitud' }).getAttribute('href'), '/mis-solicitudes');
    await noScriptContext.close();

    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await context.newPage();
    await page.goto(`${baseUrl}/para-negocios`, { waitUntil: 'domcontentloaded' });
    const mobile = await verifyLayout(page, 390, '390px');
    mkdirSync(dirname('test/artifacts/para-negocios-390.png'), { recursive: true });
    await page.screenshot({ path: 'test/artifacts/para-negocios-390.png' });

    const reducedMotionContext = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
    const reducedMotionPage = await reducedMotionContext.newPage();
    await reducedMotionPage.goto(`${baseUrl}/para-negocios`, { waitUntil: 'domcontentloaded' });
    const accentAnimation = await reducedMotionPage.locator('main section').first().evaluate((element) => getComputedStyle(element, '::before').animationName);
    assert.equal(accentAnimation, 'none', 'accent animation respects reduced motion');
    await reducedMotionContext.close();

    let primaryHasKeyboardFocus = false;
    for (let tab = 0; tab < 24; tab += 1) {
      const focused = await page.evaluate(() => {
        const element = document.activeElement;
        if (!(element instanceof HTMLAnchorElement)) return null;
        return {
          href: element.getAttribute('href'),
          focusVisible: element.matches(':focus-visible'),
          outlineWidth: Number.parseFloat(getComputedStyle(element).outlineWidth),
        };
      });
      if (focused?.href === '/registro-negocio?mode=new') {
        primaryHasKeyboardFocus = focused.focusVisible && focused.outlineWidth >= 2;
        break;
      }
      await page.keyboard.press('Tab');
    }
    assert.equal(primaryHasKeyboardFocus, true, 'keyboard tab order reaches the primary CTA with a visible focus outline');

    await page.waitForTimeout(800);
    await page.getByRole('link', { name: 'Registrar mi negocio gratis' }).click();
    await page.waitForURL(/\/registro-negocio\?mode=new$/);
    assert.equal(new URL(page.url()).searchParams.get('mode'), 'new', 'primary CTA opens the existing registration route without submitting');
    await page.goBack({ waitUntil: 'domcontentloaded' });
    await page.getByRole('link', { name: 'Consultar mi solicitud' }).click();
    await page.waitForURL(/\/mis-solicitudes$/);

    const narrow = await verifyLayout(page, 320, '320px');
    await page.screenshot({ path: 'test/artifacts/para-negocios-320.png' });
    const desktop = await verifyLayout(page, 1280, '1280px');
    await page.screenshot({ path: 'test/artifacts/para-negocios-1280.png' });

    console.log('Landing CTA Y:', Math.round(mobile.ctaTop), 'to', Math.round(mobile.ctaBottom), 'at 390px; 320px:', Math.round(narrow.ctaBottom), 'desktop:', Math.round(desktop.ctaBottom));
    console.log('PASS: 320/390/1280, primary and secondary routes, static text without JavaScript, three review steps, no paid/unsupported claims, no overflow, reduced motion.');
    await context.close();
  } finally {
    if (browser) await browser.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
