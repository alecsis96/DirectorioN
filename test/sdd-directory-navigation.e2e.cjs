/* eslint-disable @typescript-eslint/no-require-imports, no-console */
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const baseUrl = process.env.TEST_BASE_URL || 'http://127.0.0.1:3102';
(async () => {
 const browser=await chromium.launch({headless:true, executablePath:'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'});
 const page=await browser.newPage({viewport:{width:390,height:844}});
 const errors=[]; page.on('pageerror',e=>errors.push(e.message));
 const count=async names=>{const text=await page.locator('body').innerText();return names.filter(n=>text.includes(n)).length};
 try {
 await page.goto(`${baseUrl}/`,{waitUntil:'networkidle'});
 assert.equal(await page.locator('#home-search:visible').count(),1,'one visible search on Home');
 assert.equal(await page.getByRole('link',{name:/Comida/}).count(),1,'published Comida shortcut exists');
 assert.equal(await page.getByRole('link',{name:/Servicios/}).count(),1,'published Servicios shortcut exists');
 for (const emptyCategory of ['Farmacias','Compras','Belleza']) assert.equal(await page.getByRole('link',{name:new RegExp(emptyCategory)}).count(),0,`${emptyCategory} hidden without published fixture`);
 await page.goto(`${baseUrl}/negocios`,{waitUntil:'networkidle'}); assert.equal(await count(['Pollería smoke de prueba','Pollería de prueba','Servicio de prueba sin contacto']),3,'global fixture count');
 await page.goto(`${baseUrl}/`,{waitUntil:'networkidle'});
 await page.getByRole('link',{name:/Comida/}).first().click(); await page.waitForURL(/g=food/); await page.waitForTimeout(500);
 assert.equal(new URL(page.url()).searchParams.get('g'),'food'); assert.equal(await count(['Pollería smoke de prueba','Pollería de prueba','Servicio de prueba sin contacto']),2,'food fixture count');
 await page.reload({waitUntil:'networkidle'}); assert.equal(new URL(page.url()).searchParams.get('g'),'food'); assert.equal(await count(['Pollería smoke de prueba','Pollería de prueba','Servicio de prueba sin contacto']),2,'food reload count');
 await page.goBack({waitUntil:'networkidle'}); assert.equal(new URL(page.url()).pathname,'/');
 await page.goto(`${baseUrl}/negocios?g=services`,{waitUntil:'networkidle'}); assert.equal(await page.locator('input[placeholder="Buscar..."]:visible').count(),1,'one visible search on directory'); assert.equal(await count(['Pollería smoke de prueba','Pollería de prueba','Servicio de prueba sin contacto']),1,'service fixture count');
 await page.reload({waitUntil:'networkidle'}); assert.equal(new URL(page.url()).searchParams.get('g'),'services'); assert.equal(await count(['Pollería smoke de prueba','Pollería de prueba','Servicio de prueba sin contacto']),1,'service reload count');
 const search=page.locator('input[placeholder="Buscar..."]:visible').first(); await search.fill('Servicio de prueba'); await page.waitForURL(/q=Servicio/); assert.equal(await count(['Pollería smoke de prueba','Pollería de prueba','Servicio de prueba sin contacto']),1,'query result count'); await search.fill(''); await page.waitForTimeout(700); assert.equal(new URL(page.url()).searchParams.has('q'),false,'clear removes query'); await page.getByRole('button',{name:'Limpiar filtros'}).click(); await page.waitForTimeout(500); assert.equal(new URL(page.url()).searchParams.has('g'),false,'clear filters removes group'); assert.equal(await count(['Pollería smoke de prueba','Pollería de prueba','Servicio de prueba sin contacto']),3,'clear restores global list');
 await page.setViewportSize({width:1280,height:900}); await page.goto(`${baseUrl}/`); assert.equal(await page.locator('#home-search:visible').count(),1,'one desktop Home search');
 await page.getByRole('link',{name:/Servicios/}).first().click(); await page.waitForURL(/g=services/); assert.equal(await count(['Pollería smoke de prueba','Pollería de prueba','Servicio de prueba sin contacto']),1,'desktop services count'); assert.deepEqual(errors,[]);
 console.log('PASS 390px+1280px; food=2/services=1; SSR, reload, back, search, clear; one visible search per route.');
 } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1});
