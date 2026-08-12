// 后台 logo 应用验证：登录页 + 登录进 dashboard 侧边栏（深 + 浅）
const { chromium } = require('playwright');
const path = require('node:path');
const SHOTS = '/Users/jindy/WorkBuddy/湖北鸿萌新材料公司网站/screenshots';
const ADM = 'http://127.0.0.1:5174/admin/';

(async () => {
  const browser = await chromium.launch();

  // 登录页
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    await page.goto(ADM + 'login', { waitUntil: 'networkidle' });
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(SHOTS, 'admin-login.png') });
    console.log('admin login page done');
    await ctx.close();
  }

  // 侧边栏：深 + 浅
  for (const mode of ['dark', 'light']) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    await page.goto(ADM + 'login', { waitUntil: 'networkidle' });
    await page.waitForTimeout(300);
    await page.getByPlaceholder('用户名').fill('admin');
    await page.getByPlaceholder('密码').fill('admin123456');
    await page.getByRole('button', { name: '登 录' }).click();
    await page.waitForURL(u => !String(u).includes('/login'), { timeout: 10000 });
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
  console.log('ADMIN DONE');
})();