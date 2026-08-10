#!/usr/bin/env node
/**
 * scripts/verify_footer_links.cjs
 *
 * 页脚「产品分类」对账：原站渲染 DOM  ⇄  新站 /api/footer_links。
 *
 * 原站权威源：site/rendered_dom.html —— 直接解析 .footer-column 里
 * <h3 class="footer-title">产品分类</h3> 之后 <ul> 内的 .el-link__inner 文本，
 * 不写死任何期望值，避免「用答案对答案」。
 *
 * 新站数据源（按优先级自动选择）：
 *   1) HTTP：GET $API_BASE/api/footer_links（默认 http://localhost:3001）
 *   2) 服务未启动时回落到直接读 backend/site.db 的 footer_links 表
 *
 * 用法： node scripts/verify_footer_links.cjs
 * 退出码：0 = 对账通过，1 = 存在缺失/多余
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const DOM = path.join(ROOT, 'site', 'rendered_dom.html');
const DB_PATH = path.join(ROOT, 'backend', 'site.db');
const API_BASE = process.env.API_BASE || 'http://localhost:3001';
const FOOTER_GROUP = '产品中心'; // 新站分组名（原站列标题为「产品分类」）

/**
 * 从原站渲染 DOM 中抽取页脚「产品分类」列的条目文本。
 * @returns {string[]} 按原站渲染顺序排列的分类名
 */
function readOriginal() {
  const html = fs.readFileSync(DOM, 'utf8');
  const start = html.indexOf('footer-container');
  if (start < 0) throw new Error('rendered_dom.html 中未找到 footer-container');
  const footer = html.slice(start);
  const columns = footer.split('class="footer-column"').slice(1);
  for (const col of columns) {
    const title = /class="footer-title">([^<]+)</.exec(col);
    if (!title || !/产品分类|Product Categories/.test(title[1])) continue;
    return [...col.matchAll(/class="el-link__inner">([^<]*)</g)].map((m) => m[1]);
  }
  throw new Error('原站页脚未找到「产品分类」列');
}

/**
 * 读取新站页脚链接（优先 HTTP，失败回落 SQLite）。
 * @returns {Promise<{source: string, rows: Array<object>}>} 数据来源标识与行数组
 */
async function readLocal() {
  try {
    const res = await fetch(`${API_BASE}/api/footer_links`, {
      signal: AbortSignal.timeout(3000),
    });
    if (res.ok) return { source: `${API_BASE}/api/footer_links`, rows: await res.json() };
    console.warn(`  接口返回 ${res.status}，回落读取 site.db`);
  } catch {
    console.warn('  后端服务未响应，回落读取 site.db');
  }
  const { DatabaseSync } = require('node:sqlite');
  const db = new DatabaseSync(DB_PATH);
  return {
    source: DB_PATH,
    rows: db.prepare('SELECT group_name,title,title_en,link,sort FROM footer_links').all(),
  };
}

(async () => {
  const original = readOriginal();
  const { source, rows } = await readLocal();
  const local = rows
    .filter((r) => r.group_name === FOOTER_GROUP)
    .sort((a, b) => a.sort - b.sort)
    .map((r) => r.title);

  console.log(`原站（site/rendered_dom.html 「产品分类」列）共 ${original.length} 条：`);
  original.forEach((n, i) => console.log(`  ${i + 1}. ${n}`));
  console.log(`\n新站（${source} 分组「${FOOTER_GROUP}」）共 ${local.length} 条：`);
  local.forEach((n, i) => console.log(`  ${i + 1}. ${n}`));

  const missing = original.filter((n) => !local.includes(n));
  const extra = local.filter((n) => !original.includes(n));
  const orderOk = original.join('|') === local.join('|');

  console.log('\n---- 对账结果 ----');
  console.log(`缺失: ${missing.length ? missing.join('、') : '无'}`);
  console.log(`多余: ${extra.length ? extra.join('、') : '无'}`);
  console.log(`顺序: ${orderOk ? '与原站一致' : '与原站不一致'}`);

  const pass = !missing.length && !extra.length && orderOk;
  console.log(pass ? '\nFOOTER_PRODUCTS: PASS' : '\nFOOTER_PRODUCTS: FAIL');
  process.exit(pass ? 0 : 1);
})();
