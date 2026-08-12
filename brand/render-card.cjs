const { chromium } = require('playwright');
const path = require('node:path');
const card = path.join(__dirname, '鸿萌-预览卡片.html');
const out = path.join(__dirname, '鸿萌-品牌预览卡片.png');
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ deviceScaleFactor: 2, viewport: { width: 1040, height: 1000 } });
  await page.goto('file://' + card, { waitUntil: 'networkidle' });
  await page.screenshot({ path: out, fullPage: true });
  await browser.close();
  console.log('OK ' + out);
})();
