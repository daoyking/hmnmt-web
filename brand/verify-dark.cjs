// 关键回归验证：深色模式下 logo-dark.svg 是否清晰渲染、isDark 是否正确切换
// 主题 store 读的是纯字符串 'light'|'dark'，不是 JSON
const { chromium } = require('playwright');
const path = require('node:path');
const SHOTS = '/Users/jindy/WorkBuddy/湖北鸿萌新材料公司网站/screenshots';
const FE = 'http://127.0.0.1:4173';

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
  // 关键修复：写纯字符串
  await ctx.addInitScript(() => { localStorage.setItem('hmnmt-theme', 'dark'); });
  const page = await ctx.newPage();

  // header / footer 深色
  await page.goto(FE + '/', { waitUntil: 'networkidle' });
  await page.waitForSelector('header');
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(SHOTS, 'fe-header-dark.png') });
  console.log('  shot: fe-header-dark.png');
  const footer = await page.$('footer');
  await footer.scrollIntoViewIfNeeded();
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(SHOTS, 'fe-footer-dark.png') });
  console.log('  shot: fe-footer-dark.png');

  // loading 深色：放慢网络，截首屏加载画面
  await ctx.close();
  const ctx2 = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
  await ctx2.addInitScript(() => { localStorage.setItem('hmnmt-theme', 'dark'); });
  const p2 = await ctx2.newPage();
  const cdp = await p2.context().newCDPSession(p2);
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 200, downloadThroughput: 32*1024, uploadThroughput: 32*1024 });
  await p2.goto(FE + '/', { waitUntil: 'domcontentloaded' });
  await p2.waitForSelector('#app-loading');
  await p2.waitForTimeout(1000);
  await p2.screenshot({ path: path.join(SHOTS, 'fe-loading-dark.png') });
  console.log('  shot: fe-loading-dark.png');

  await browser.close();
  console.log('DONE');
})();