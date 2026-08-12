const { chromium } = require('playwright');

const ADMIN = 'http://localhost:4273';
const OUT = '/Users/jindy/WorkBuddy/湖北鸿萌新材料公司网站/screenshots';

(async () => {
  const browser = await chromium.launch();

  async function adminShot(mode, file) {
    const c = await browser.newContext({ viewport: { width: 1280, height: 860 } });
    const pg = await c.newPage();
    await pg.addInitScript((m) => {
      try { localStorage.setItem('admin_token', 'dummy'); localStorage.setItem('hmnmt-admin-mode', m); } catch (e) {}
    }, mode);
    await pg.goto(ADMIN + '/', { waitUntil: 'networkidle' });
    await pg.waitForTimeout(500);
    const info = await pg.evaluate(() => {
      const img = document.querySelector('.aside .brand img, .brand-logo img');
      return img ? { src: img.getAttribute('src'), theme: document.documentElement.dataset.theme, darkClass: document.documentElement.classList.contains('dark') } : null;
    });
    console.log(`admin ${mode} ->`, JSON.stringify(info));
    await pg.screenshot({ path: file });
    console.log('saved', file);
    await c.close();
  }

  await adminShot('dark', OUT + '/admin-dark.png');
  await adminShot('light', OUT + '/admin-light.png');

  await browser.close();
})();
