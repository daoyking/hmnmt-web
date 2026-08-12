const { chromium } = require('playwright');

const OUT = '/Users/jindy/WorkBuddy/湖北鸿萌新材料公司网站/screenshots';
const BASE = 'http://localhost:4273/admin';

async function go(page, url, selector) {
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 15000 });
  await page.waitForSelector(selector, { timeout: 8000 });
  await page.waitForTimeout(700);
}

(async () => {
  const browser = await chromium.launch();

  // 1) 登录页
  {
    const ctx = await browser.newContext({ viewport: { width: 1100, height: 760 } });
    const page = await ctx.newPage();
    await go(page, `${BASE}/login`, '.brand-mark');
    const info = await page.evaluate(() => {
      const el = document.querySelector('.brand-mark');
      return el ? { src: el.getAttribute('src'), alt: el.getAttribute('alt'), w: el.clientWidth } : null;
    });
    console.log('LOGIN brand-mark ->', JSON.stringify(info));
    await page.screenshot({ path: `${OUT}/admin-login.png` });
    await ctx.close();
  }

  // 2) 浅色模式侧边栏
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 820 } });
    await ctx.addInitScript(() => {
      try {
        localStorage.setItem('hmnmt-admin-mode', 'light');
        localStorage.setItem('admin_token', 'dummy');
      } catch (e) {}
    });
    const page = await ctx.newPage();
    await go(page, `${BASE}/`, '.aside');
    const probe = await page.evaluate(() => {
      const aside = document.querySelector('.aside');
      const item = document.querySelector('.aside .el-menu-item.is-active') || document.querySelector('.aside .el-menu-item');
      const cs = aside ? getComputedStyle(aside) : null;
      return {
        theme: document.documentElement.getAttribute('data-theme'),
        sidebarBg: cs ? cs.backgroundImage.slice(0, 50) : null,
        itemColor: item ? getComputedStyle(item).color : null,
        logo: document.querySelector('.brand .brand-mark')?.getAttribute('src'),
      };
    });
    console.log('ADMIN LIGHT ->', JSON.stringify(probe));
    await (await page.$('.aside')).screenshot({ path: `${OUT}/admin-sidebar-light.png` });
    await ctx.close();
  }

  // 3) 深色模式侧边栏
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 820 } });
    await ctx.addInitScript(() => {
      try {
        localStorage.setItem('hmnmt-admin-mode', 'dark');
        localStorage.setItem('admin_token', 'dummy');
      } catch (e) {}
    });
    const page = await ctx.newPage();
    await go(page, `${BASE}/`, '.aside');
    const probe = await page.evaluate(() => {
      const aside = document.querySelector('.aside');
      const item = document.querySelector('.aside .el-menu-item.is-active') || document.querySelector('.aside .el-menu-item');
      const cs = aside ? getComputedStyle(aside) : null;
      return {
        theme: document.documentElement.getAttribute('data-theme'),
        sidebarBg: cs ? cs.backgroundImage.slice(0, 50) : null,
        itemColor: item ? getComputedStyle(item).color : null,
        logo: document.querySelector('.brand .brand-mark')?.getAttribute('src'),
      };
    });
    console.log('ADMIN DARK ->', JSON.stringify(probe));
    await (await page.$('.aside')).screenshot({ path: `${OUT}/admin-sidebar-dark.png` });
    await ctx.close();
  }

  await browser.close();
  console.log('done');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
