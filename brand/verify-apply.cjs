// 端到端验证（新 logo 应用到网站 + 后台）
// 真实端口：admin dev = 5173 (/admin/)，frontend dev = 5174
const { chromium } = require('playwright');
const path = require('node:path');
const SHOTS = '/Users/jindy/WorkBuddy/湖北鸿萌新材料公司网站/screenshots';
const FE = 'http://127.0.0.1:5174';        // 前端 dev
const ADM = 'http://localhost:5173/admin/'; // 后台 dev（监听 IPv6 ::1，必须用 localhost，不能用 127.0.0.1）

(async () => {
  const browser = await chromium.launch();

  // ============ 网站：header / footer 浅 + 深 ============
  for (const mode of ['light', 'dark']) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
    await ctx.addInitScript(m => localStorage.setItem('hmnmt-theme', m), mode);
    const page = await ctx.newPage();
    await page.goto(FE + '/', { waitUntil: 'networkidle' });
    await page.waitForSelector('header');
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(SHOTS, `fe-header-${mode}.png`) });
    const footer = await page.$('footer');
    if (footer) { await footer.scrollIntoViewIfNeeded(); await page.waitForTimeout(200); await page.screenshot({ path: path.join(SHOTS, `fe-footer-${mode}.png`) }); }
    console.log('fe', mode, 'done');
    await ctx.close();
  }

  // ============ 网站：首屏 loading 浅 + 深（commit 即截，dev 慢加载足够看到 splash） ============
  for (const mode of ['light', 'dark']) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
    await ctx.addInitScript(m => localStorage.setItem('hmnmt-theme', m), mode);
    const page = await ctx.newPage();
    await page.goto(FE + '/', { waitUntil: 'commit' });
    await page.waitForSelector('#app-loading', { timeout: 8000 });
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(SHOTS, `fe-loading-${mode}.png`) });
    console.log('loading', mode, 'done');
    await ctx.close();
  }

  // ============ 后台：登录页 ============
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    await page.goto(ADM + 'login', { waitUntil: 'networkidle' });
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(SHOTS, 'admin-login.png') });
    console.log('admin login page done');
    await ctx.close();
  }

  // ============ 后台：登录进 dashboard，侧边栏 深 + 浅 ============
  for (const mode of ['dark', 'light']) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    await page.goto(ADM + 'login', { waitUntil: 'networkidle' });
    await page.waitForTimeout(300);
    await page.getByPlaceholder('用户名').fill('admin');
    await page.getByPlaceholder('密码').fill('admin123456');
    await page.getByRole('button', { name: '登 录' }).click();
    // admin 使用 hash 路由（路径始终 /admin/login，变化的是 #/dashboard），按侧边栏元素判断
    await page.waitForSelector('.aside', { timeout: 10000 });
    await page.waitForTimeout(1000);
    if (mode === 'light') {
      await page.click('.mode-fab').catch(() => {});
      await page.waitForSelector('.mode-pop .el-dropdown-menu__item', { timeout: 3000 }).catch(() => {});
      await page.click('.mode-pop .el-dropdown-menu__item >> nth=0').catch(() => {});
      await page.waitForTimeout(600);
    }
    await page.screenshot({ path: path.join(SHOTS, `admin-sidebar-${mode}.png`) });
    console.log('admin sidebar', mode, 'done');
    await ctx.close();
  }

  await browser.close();
  console.log('ALL DONE');
})();