/**
 * 产品中心 1:1 终检。
 *
 * 三方一致性校验：
 *   A. 原站 i18n 字典枚举出的产品全集（.tmp_original_products.json）
 *   B. backend/products_full.json / products_seed.json
 *   C. 线上接口 /api/site/full 返回的 products
 * 外加原站导航树 useBaseData 的显式产品清单核对。
 *
 * 用法：node scripts/final_1to1_check.js [apiUrl]
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { execFileSync } from 'node:child_process';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BACKEND = path.resolve(__dirname, '..');
const API = process.argv[2] || 'http://localhost:3001/api/site/full';

/** 原站导航树 useBaseData 中显式列出的产品（权威）。 */
const NAV_EXPLICIT = {
  通用型环氧树脂: ['HM128', 'HM127', 'HM170', 'HM126', 'HM901', 'HM901-75'],
  通用型活性稀释剂: [
    'HM-207',
    'HM-215',
    'HM-216',
    'HM-669',
    'HM-692',
    'HM-622',
    'HM-632',
    'HM-678',
    'HM-691',
    'HM-AGE',
  ],
  聚醚胺: [
    '聚醚胺HM230',
    '聚醚胺HM400',
    '聚醚胺HM403',
    '聚醚胺HM2000',
    '聚醚胺HM5000',
    '聚醚胺HM600',
  ],
  特种胺: [
    "4,4'-二氨基二环己基甲烷(HMDA)",
    '异佛尔酮二胺(IPDA)',
    '间苯二甲胺(MXDA)',
    '己二胺(1,6-己二胺)',
    '戊二胺(1,5-戊二胺)',
  ],
};

/** 原站 5 大分类及其顺序。 */
const CATEGORIES = ['功能性树脂', '催化剂与助剂', '胺类产品', '环氧稀释剂', '固化剂'];

let failures = 0;

/**
 * 断言并打印结果。
 * @param {boolean} ok 是否通过
 * @param {string} label 检查项名称
 * @param {string} detail 明细
 * @returns {void}
 */
function check(ok, label, detail = '') {
  if (!ok) failures += 1;
  console.log(`${ok ? '✅' : '❌'} ${label}${detail ? ' — ' + detail : ''}`);
}

async function main() {
  const full = JSON.parse(fs.readFileSync(path.join(BACKEND, 'products_full.json'), 'utf8'));
  const seed = JSON.parse(fs.readFileSync(path.join(BACKEND, 'products_seed.json'), 'utf8'));
  const original = JSON.parse(
    fs.readFileSync(path.join(BACKEND, '.tmp_original_products.json'), 'utf8'),
  );
  const originalList = Array.isArray(original) ? original : original.products || [];

  console.log('=== 1. 数量一致性 ===');
  check(
    full.length === originalList.length,
    '原站枚举 vs products_full.json',
    `${originalList.length} vs ${full.length}`,
  );
  check(seed.length === full.length, 'products_seed.json 同步', `${seed.length}`);

  const db = new DatabaseSync(path.join(BACKEND, 'site.db'));
  const dbCount = db.prepare('SELECT COUNT(*) c FROM products').get().c;
  check(dbCount === full.length, 'site.db products 表', `${dbCount}`);

  console.log('=== 2. 接口一致性 ===');
  let api = null;
  // 支持传入本地快照文件（沙箱下 node 无出网权限时，由外层 curl 落盘后校验）
  if (!/^https?:/i.test(API) && fs.existsSync(API)) {
    api = JSON.parse(fs.readFileSync(API, 'utf8'));
  }
  try {
    if (!api) {
      const res = await fetch(API);
      api = await res.json();
    }
  } catch {
    // 沙箱环境下 node 的 fetch 可能被网络策略拦截，回退到 curl
    try {
      const out = execFileSync('curl', ['-s', '--max-time', '20', API], {
        encoding: 'utf8',
        maxBuffer: 64 * 1024 * 1024,
      });
      api = JSON.parse(out);
    } catch (err2) {
      check(false, `接口 ${API} 可访问`, err2.message);
    }
  }
  if (api) {
    const ap = api.products || [];
    check(ap.length === full.length, `${API} 产品数`, `${ap.length}`);
    check(
      ap.every((p) => p.image === ''),
      'image 字段全部为空串（走 placeholder.js）',
      `非空 ${ap.filter((p) => p.image).length} 条`,
    );
    const names = new Set(ap.map((p) => p.name));
    const fabricated = ['HM51', 'HM6614', 'HM6615', 'HM6618', 'HM6619', 'HM6620'];
    check(
      fabricated.every((n) => !names.has(n)),
      '自造产品已全部剔除',
      fabricated.filter((n) => names.has(n)).join(',') || '无残留',
    );
  }

  console.log('=== 3. 分类（原站 5 个 Tab）===');
  const byCat = {};
  full.forEach((p) => {
    byCat[p.category] = (byCat[p.category] || 0) + 1;
  });
  check(Object.keys(byCat).length === 5, '分类数为 5', Object.keys(byCat).length + '');
  CATEGORIES.forEach((c) => check(!!byCat[c], `分类存在：${c}`, `${byCat[c] || 0} 个产品`));

  console.log('=== 4. 导航树显式产品清单（useBaseData 权威）===');
  for (const [series, expected] of Object.entries(NAV_EXPLICIT)) {
    const actual = full.filter((p) => p.sub_series === series).map((p) => p.name);
    const missing = expected.filter((n) => !actual.includes(n));
    const isExact = missing.length === 0 && actual.length === expected.length;
    // 通用型环氧树脂允许多出 HM190（原站有 i18n 内容但导航未列出）
    const extra = actual.filter((n) => !expected.includes(n));
    const tolerated = series === '通用型环氧树脂' && extra.length === 1 && extra[0] === 'HM190';
    check(
      missing.length === 0 && (isExact || tolerated),
      `${series}（应含 ${expected.length} 个）`,
      `实到 ${actual.length}${missing.length ? '，缺 ' + missing.join(',') : ''}` +
        `${extra.length ? '，额外 ' + extra.join(',') : ''}`,
    );
  }

  console.log('=== 5. 逐字描述抽样 ===');
  const samples = [
    ['HM128', 'HM128也常被称为 E-128 或 E-51 树脂（对应环氧值约 0.51）。'],
    [
      'HM126',
      'HM126又称作E44 树脂（Epoxy Resin E44），化学名称为双酚 A 型环氧树脂，是目前应用最广泛、通用性最强的中等黏度液态环氧树脂。',
    ],
  ];
  samples.forEach(([name, expect]) => {
    const p = full.find((x) => x.name === name);
    check(!!p && p.description === expect, `${name} 描述与原站逐字一致`, p ? '' : '产品不存在');
  });

  console.log(
    '\n' +
      (failures === 0
        ? '🎉 全部检查通过（IS_PASS: YES）'
        : `⚠️ 有 ${failures} 项未通过（IS_PASS: NO）`),
  );
  process.exitCode = failures === 0 ? 0 : 1;
}

main().catch((err) => {
  console.error('终检异常:', err);
  process.exitCode = 2;
});
