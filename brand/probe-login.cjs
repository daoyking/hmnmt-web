// 探查后台登录页真实 DOM，找用户名/密码输入框
const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.goto('http://127.0.0.1:5173/admin/login', { waitUntil: 'networkidle' });
  await page.waitForTimeout(800);
  const info = await page.evaluate(() => {
    const inputs = Array.from(document.querySelectorAll('input'));
    return {
      title: document.title,
      url: location.href,
      hasLoginForm: !!document.querySelector('.login') || !!document.querySelector('form'),
      inputs: inputs.map(i => ({
        type: i.type,
        placeholder: i.placeholder,
        autocomplete: i.autocomplete,
        name: i.name,
        visible: !!(i.offsetParent),
      })),
      buttons: Array.from(document.querySelectorAll('button')).map(b => b.textContent.trim()).filter(Boolean),
      bodyText: document.body.innerText.slice(0, 300),
    };
  });
  console.log(JSON.stringify(info, null, 2));
  await browser.close();
})();