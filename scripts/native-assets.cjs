// App-Icons und Startbildschirme für die native Hülle aus public/icon.svg erzeugen.
// Aufruf: node scripts/native-assets.cjs  (danach python3 scripts/native-assets.py)
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
(async () => {
  const svg = fs.readFileSync(path.join(__dirname, '../public/icon.svg'), 'utf8');
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1024, height: 1024 } });
  await p.setContent(`<html><body style="margin:0;background:transparent">${svg.replace('<svg ', '<svg width="1024" height="1024" ')}</body></html>`);
  await p.screenshot({ path: '/tmp/hoptrack-icon-1024.png', omitBackground: true });
  await b.close();
  console.log('ok /tmp/hoptrack-icon-1024.png');
})();
