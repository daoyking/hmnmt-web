const { chromium } = require('playwright');

const FE = 'http://localhost:4173';
const ADMIN = 'http://localhost:4273';
const OUT = '/Users/jindy/WorkBuddy/湖北鸿萌新材料公司网站/screenshots';
const fs = require('fs');
fs.mkdirSync(OUT, { recursive: true });

async function shot(page, path, full = true) {
  await page.screenshot({ path, fullPage: full });
  console.log('saved', path);
}

(async () => {
  const browser = await chromium.launch();

  // ---------- Frontend: full page light / dark ----------
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });

  // Light
  let p = await ctx.newPage();
  await p.addInitScript(() => { try { localStorage.setItem('hmnmt-theme', 'light'); } catch (e) {} });
  await p.goto(FE + '/', { waitUntil: 'networkidle' });
  await p.waitForTimeout(400);
  await shot(p, OUT + '/fe-light.png');

  // Dark
  p = await ctx.newPage();
  await p.addInitScript(() => { try { localStorage.setItem('hmnmt-theme', 'dark'); } catch (e) {} });
  await p.goto(FE + '/', { waitUntil: 'networkidle' });
  await p.waitForTimeout(400);
  await shot(p, OUT + '/fe-dark.png');

  // Loading splash (block entry bundle so #app-loading stays)
  async function loadShot(theme, file) {
    const c = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const pg = await c.newPage();
    await pg.route('**/assets/index-*.js', (route) => route.abort());
    await pg.addInitScript((t) => { try { localStorage.setItem('hmnmt-theme', t); } catch (e) {} }, theme);
    await pg.goto(FE + '/', { waitUntil: 'domcontentloaded' });
    await pg.waitForTimeout(350);
    await shot(pg, file, false);
    await c.close();
  }
  await loadShot('light', OUT + '/loading-light.png');
  await loadShot('dark', OUT + '/loading-dark.png');
  await ctx.close();

  // ---------- Admin: sidebar dark (default) / light ----------
  async function adminShot(mode, file) {
    const c = await browser.newContext({ viewport: { width: 1280, height: 860 } });
    const pg = await c.newPage();
    await pg.addInitScript((m) => {
      try { localStorage.setItem('admin_token', 'dummy'); localStorage.setItem('hmnmt-admin-mode', m); } catch (e) {}
    }, mode);
    await pg.goto(ADMIN + '/', { waitUntil: 'networkidle' });
    await pg.waitForTimeout(500);
    // confirm which logo asset is rendered in the sidebar brand
    const info = await pg.evaluate(() => {
      const img = document.querySelector('.aside .brand img, .brand-logo img');
      return img ? { src: img.getAttribute('src'), theme: document.documentElement.dataset.theme, darkClass: document.documentElement.classList.contains('dark') } : null;
    });
    console.log(`admin ${mode} ->`, JSON.stringify(info));
    await shot(pg, file, false);
    await c.close();
  }
  await adminShot('dark', OUT + '/admin-dark.png');
  await adminShot('light', OUT + '/admin-light.png');

  await browser.close();
})();
