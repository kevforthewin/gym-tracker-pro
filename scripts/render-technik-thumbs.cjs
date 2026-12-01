/**
 * Rendert die Vorschaubilder für „Technik“ (public/technik/<key>.webp).
 * Voraussetzung: Dev-Server läuft (npx vite --port 5179). Aufruf:
 *   node scripts/render-technik-thumbs.cjs <ausgabeordner-für-png> <key1,key2,...>
 * Danach: python3 scripts/thumbs-to-webp.py <ausgabeordner-für-png>
 */
const { chromium } = require('playwright');
const [, , out, keys] = process.argv;
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await (await b.newContext({ viewport: { width: 300, height: 300 }, deviceScaleFactor: 2 })).newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  for (const key of keys.split(',')) {
    await p.goto(`http://localhost:5179/#/dev3d?id=${key}&k=0.8&w=256&h=256&bg=%231c1c1e&fit=0.8`);
    await p.waitForSelector('[data-ready]', { timeout: 30000 });
    await p.locator('canvas').screenshot({ path: `${out}/${key}.png` });
  }
  console.log('fertig', keys.split(',').length, 'Fehler', errs.slice(0, 3));
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
