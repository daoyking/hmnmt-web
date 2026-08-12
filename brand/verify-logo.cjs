const { chromium } = require('playwright');
const path = require('node:path');

const SHOTS = '/Users/jindy/WorkBuddy/湖北鸿萌新材料公司网站/screenshots';
const FE = 'http://127.0.0.1:4173';
const ADM = 'http://localhost:4273/admin/';

(async () => {
  const browser = await chromium.launch();

  const shoot = async (page, name) => {
    await page.screenshot({ path: path.join(SHOTS, name) });
    console.log('  shot:', name);
  };

  // ============ Frontend header (light + dark) ============
  for (const mode of ['light', 'dark']) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
    await ctx.addInitScript(m => {
      localStorage.setItem('hmnmt-theme', JSON.stringify({ mode: m }));
    }, mode);
    const page = await ctx.newPage();
    await page.goto(FE + '/', { waitUntil: 'networkidle' });
    await page.waitForSelector('header');
    // Capture header band (top 96px)
    await shoot(page, `fe-header-${mode}.png`);
    // Capture footer band
    const footer = await page.$('footer');
    if (footer) {
      await footer.scrollIntoViewIfNeeded();
      await page.waitForTimeout(200);
      await shoot(page, `fe-footer-${mode}.png`);
    }
    await ctx.close();
  }

  // ============ Frontend loading screen ============
  // Throttle network so loading screen is capturable; also set theme via init
  for (const mode of ['light', 'dark']) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
    await ctx.addInitScript(m => {
      localStorage.setItem('hmnmt-theme', JSON.stringify({ mode: m }));
    }, mode);
    const page = await ctx.newPage();
    // Slow down JS so loading screen lingers
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 200, downloadThroughput: 64*1024, uploadThroughput: 64*1024 });
    await page.goto(FE + '/', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#app-loading');
    await page.waitForTimeout(800);
    await shoot(page, `fe-loading-${mode}.png`);
    await ctx.close();
  }

  // ============ Admin login ============
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    await page.goto(ADM, { waitUntil: 'networkidle' });
    await page.waitForTimeout(400);
    await shoot(page, 'admin-login.png');
    await ctx.close();
  }

  // ============ Admin sidebar (light + dark) ============
  // Login first then capture dashboard sidebar
  for (const mode of ['light', 'dark']) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
    await ctx.addInitScript(m => {
      localStorage.setItem('hmnmt-admin-mode', JSON.stringify({ mode: m }));
    }, mode);
    const page = await ctx.newPage();
    await page.goto(ADM + 'login', { waitUntil: 'networkidle' });
    await page.waitForSelector('input');
    await page.fill('input[autocomplete="username"]', 'admin');
    await page.fill('input[type="password"]', 'admin123');
    await page.click('button[type="submit"]');
    await page.waitForURL(u => !String(u).endsWith('/login'), { timeout: 10000 }).catch(() => {});
    await page.waitForTimeout(600);
    await shoot(page, `admin-sidebar-${mode}.png`);
    await ctx.close();
  }

  await browser.close();
  console.log('DONE');
})();