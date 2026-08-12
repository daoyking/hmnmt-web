const { chromium } = require('playwright');
const path = require('path');

const outDir = process.argv[2] || path.resolve(__dirname, 'screenshots');
const url = 'http://localhost:4173/';

(async () => {
  const browser = await chromium.launch();

  async function shot(mode, file) {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await context.newPage();
    // 在应用脚本运行前写入 localStorage，走真实 theme store 初始化路径
    await page.addInitScript((m) => {
      try { localStorage.setItem('hmnmt-theme', m); } catch (e) {}
    }, mode);
    await page.goto(url);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(700);

    const info = await page.evaluate(() => {
      const el = document.querySelector('.brand-logo img');
      return {
        src: el ? el.getAttribute('src') : null,
        theme: document.documentElement.getAttribute('data-theme'),
      };
    });
    console.log(`[${mode}]`, JSON.stringify(info));

    const header = await page.locator('.site-header');
    await header.screenshot({ path: path.join(outDir, file), type: 'png' });
    await context.close();
  }

  await shot('light', 'header-light.png');
  await shot('dark', 'header-dark.png');

  await browser.close();
  console.log('screenshots saved:', outDir);
})();
