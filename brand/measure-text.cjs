// 测量横版 lockup 中两行文字的实际渲染宽度，用于设置 textLength 精确对齐
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');

const svgPath = path.join(__dirname, '鸿萌-logo-horizontal.svg');
const svg = fs.readFileSync(svgPath, 'utf8');

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 800, height: 300 } });
  await page.setContent(`<!DOCTYPE html><html><body style="margin:0">${svg}</body></html>`);
  await page.waitForTimeout(200);
  const widths = await page.evaluate(() => {
    const texts = Array.from(document.querySelectorAll('text'));
    return texts.map(t => ({
      text: t.textContent.slice(0, 24),
      w: t.getBBox().width,
      x: t.getBBox().x
    }));
  });
  console.log(JSON.stringify(widths, null, 2));
  await browser.close();
})();