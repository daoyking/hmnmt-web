#!/usr/bin/env node
/**
 * backend/scripts/seed_contact.cjs
 *
 * 幂等回填原站权威联系方式（电话 / 邮箱 / 地址）到 site_settings 与 contact 两张表。
 *
 * 权威来源：site/rendered_dom.html 的 <section class="contact-section" id="contactUs">，
 * 逐字抠出，分隔符 " / " 的空格、+86 手机号写法一律照抄，不做规整：
 *   公司地址  湖北省武汉市武汉经济技术开发区武汉经开未来城1栋702
 *   联系电话  027-81885188 / +8619064044464
 *   电子邮箱  info@hmnmt.com / alan.chen@hmnmt.com
 * 「上班时间 周一至周五 8:30-17:30」是纯展示文案，前端 i18n 硬编码，不入库。
 *
 * 背景：db.js 的 seed() 只在库为空时执行，历史库里这两列是空字符串，
 * 导致前端联系区块的电话/邮箱两张卡片渲染不出来。本脚本为存量库兜底。
 *
 * 幂等策略：只在目标列为空（NULL / 空串）时写入，已有值一律不动，
 * 避免覆盖运营在后台手工改过的联系方式。--force 可强制覆盖为原站值。
 *
 * 用法：
 *   node backend/scripts/seed_contact.cjs             # 只补空值
 *   node backend/scripts/seed_contact.cjs --dry-run   # 只打印不写库
 *   node backend/scripts/seed_contact.cjs --force     # 强制覆盖为原站值
 */
const { DatabaseSync } = require('node:sqlite');
const path = require('path');

const DB_PATH = process.env.DB_PATH || path.join(__dirname, '..', 'site.db');
const DRY_RUN = process.argv.includes('--dry-run');
const FORCE = process.argv.includes('--force');

/** 原站权威值（与 backend/db.js 的 ORIGINAL_CONTACT 保持一致） */
const ORIGINAL = {
  address: '湖北省武汉市武汉经济技术开发区武汉经开未来城1栋702',
  phone: '027-81885188 / +8619064044464',
  email: 'info@hmnmt.com / alan.chen@hmnmt.com',
};

// 每张表要回填的列（两张表都有 address/phone/email 三列）
const TARGETS = [
  { table: 'site_settings', columns: ['phone', 'email', 'address'] },
  { table: 'contact', columns: ['address', 'phone', 'email'] },
];

const db = new DatabaseSync(DB_PATH);

function isBlank(v) {
  return v === null || v === undefined || String(v).trim() === '';
}

let changed = 0;
let skipped = 0;

for (const { table, columns } of TARGETS) {
  const row = db.prepare(`SELECT ${columns.join(',')} FROM ${table} WHERE id=1`).get();
  if (!row) {
    console.log(`[${table}] id=1 不存在，跳过（请先启动一次服务让 db.js seed() 建行）`);
    continue;
  }
  console.log(`\n[${table}] 回填前：${JSON.stringify(row)}`);
  for (const col of columns) {
    const want = ORIGINAL[col];
    const cur = row[col];
    if (cur === want) {
      skipped += 1;
      continue;
    }
    if (!isBlank(cur) && !FORCE) {
      console.log(`  · ${col} 已有自定义值「${cur}」，保留（如需覆盖请加 --force）`);
      skipped += 1;
      continue;
    }
    console.log(`  ~ ${col}: 「${cur ?? ''}」-> 「${want}」`);
    if (!DRY_RUN) db.prepare(`UPDATE ${table} SET ${col}=? WHERE id=1`).run(want);
    changed += 1;
  }
  if (!DRY_RUN && changed) {
    // updated_at 两张表都有，顺带刷新，便于后台看到变更时间
    db.prepare(`UPDATE ${table} SET updated_at=? WHERE id=1`).run(new Date().toISOString());
  }
  const after = db.prepare(`SELECT ${columns.join(',')} FROM ${table} WHERE id=1`).get();
  console.log(`[${table}] 回填后：${JSON.stringify(after)}`);
}

console.log(`\n写入 ${changed} 处，跳过 ${skipped} 处${DRY_RUN ? '（dry-run，未写库）' : ''}`);

// 对账：两张表的 phone/email 必须非空
const s = db.prepare('SELECT phone,email FROM site_settings WHERE id=1').get() || {};
const c = db.prepare('SELECT phone,email FROM contact WHERE id=1').get() || {};
const ok = !isBlank(s.phone) && !isBlank(s.email) && !isBlank(c.phone) && !isBlank(c.email);
console.log(ok ? '对账通过：两表 phone/email 均非空' : '对账失败：仍存在空的 phone/email');
process.exit(ok || DRY_RUN ? 0 : 1);
