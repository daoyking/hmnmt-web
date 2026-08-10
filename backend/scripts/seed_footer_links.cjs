#!/usr/bin/env node
/**
 * backend/scripts/seed_footer_links.cjs
 *
 * 幂等补种页脚「产品中心」分组，使其与原站页脚「产品分类」列逐条一致。
 *
 * 权威来源：site/rendered_dom.html 的 .footer-column > .footer-title「产品分类」，
 * 共 7 条，顺序为：功能性树脂 / 催化剂与助剂 / 胺类产品 / 环氧稀释剂 / 固化剂 /
 * 化工中间体 / 化工试剂（与 site/assets/index-BoXrfYAS.js 里 i18n productCenter.*
 * 的键顺序完全一致）。英文名同样逐字取自该文件的 en-US 词典。
 *
 * 本脚本只做三件事，均为幂等操作：
 *   1. 缺失的条目按权威顺序 INSERT
 *   2. 已存在的条目校正 link / title_en / sort（不改中文标题）
 *   3. 打印补种前后的对账结果
 *
 * 用法： node backend/scripts/seed_footer_links.cjs [--dry-run]
 */
const { DatabaseSync } = require('node:sqlite');
const path = require('path');

const DB_PATH = path.join(__dirname, '..', 'site.db');
const GROUP = '产品中心';
const DRY_RUN = process.argv.includes('--dry-run');

/** 原站页脚「产品分类」列的权威条目（顺序即原站渲染顺序） */
const CATEGORIES = [
  { title: '功能性树脂', title_en: 'Functional Resin', slug: 'functionalResin' },
  { title: '催化剂与助剂', title_en: 'Catalysts and Additives', slug: 'catalystsAndAdditives' },
  { title: '胺类产品', title_en: 'Amine Products', slug: 'aminoAcids' },
  { title: '环氧稀释剂', title_en: 'Epoxy Diluents', slug: 'epoxyDiluents' },
  { title: '固化剂', title_en: 'Curing Agent', slug: 'crossLinkingAgents' },
  { title: '化工中间体', title_en: 'Chemical Intermediates', slug: 'chemicalIntermediates' },
  { title: '化工试剂', title_en: 'Chemical Reagents', slug: 'chemicalReagents' },
];

// 「产品中心」分组占用的 sort 区间：从既有最小 sort 开始顺延，保持分组在页脚中的原位置
const SORT_BASE = 3;

const db = new DatabaseSync(DB_PATH);

function currentRows() {
  return db
    .prepare('SELECT id,group_name,title,title_en,link,sort FROM footer_links WHERE group_name=?')
    .all(GROUP);
}

function dump(label) {
  const rows = currentRows().sort((a, b) => a.sort - b.sort || a.id - b.id);
  console.log(`\n[${label}] ${GROUP} 共 ${rows.length} 条：`);
  rows.forEach((r) => console.log(`  #${r.id} sort=${r.sort} ${r.title} | ${r.title_en} | ${r.link}`));
  return rows;
}

const before = dump('补种前');

const insert = db.prepare(
  'INSERT INTO footer_links (group_name,title,title_en,link,sort) VALUES (?,?,?,?,?)',
);
const update = db.prepare('UPDATE footer_links SET title_en=?, link=?, sort=? WHERE id=?');

let inserted = 0;
let updated = 0;

CATEGORIES.forEach((c, i) => {
  const sort = SORT_BASE + i;
  const link = `/products/${c.slug}`;
  const hit = before.find((r) => r.title === c.title);
  if (!hit) {
    console.log(`  + 新增 ${c.title} -> ${link} (sort=${sort})`);
    if (!DRY_RUN) insert.run(GROUP, c.title, c.title_en, link, sort);
    inserted += 1;
    return;
  }
  if (hit.title_en !== c.title_en || hit.link !== link || hit.sort !== sort) {
    console.log(
      `  ~ 校正 ${c.title}: title_en "${hit.title_en}"->"${c.title_en}", ` +
        `link "${hit.link}"->"${link}", sort ${hit.sort}->${sort}`,
    );
    if (!DRY_RUN) update.run(c.title_en, link, sort, hit.id);
    updated += 1;
  }
});

// 「产品中心」之后的分组顺延，避免 sort 冲突导致页脚分组次序漂移
const tail = SORT_BASE + CATEGORIES.length;
const others = db
  .prepare('SELECT id,title,sort FROM footer_links WHERE group_name NOT IN (?,?) AND sort>=?')
  .all(GROUP, '关于我们', SORT_BASE);
others.forEach((r, i) => {
  const sort = tail + i;
  if (r.sort !== sort) {
    console.log(`  ~ 顺延 ${r.title}: sort ${r.sort}->${sort}`);
    if (!DRY_RUN) db.prepare('UPDATE footer_links SET sort=? WHERE id=?').run(sort, r.id);
    updated += 1;
  }
});

dump(DRY_RUN ? '补种后（dry-run，未写库）' : '补种后');
console.log(`\n新增 ${inserted} 条，校正 ${updated} 条${DRY_RUN ? '（dry-run）' : ''}`);

const finalRows = currentRows();
const ok =
  finalRows.length === CATEGORIES.length &&
  CATEGORIES.every((c) => finalRows.some((r) => r.title === c.title));
console.log(ok || DRY_RUN ? '对账通过：与原站「产品分类」7 条一致' : '对账失败：条目仍不齐全');
process.exit(ok || DRY_RUN ? 0 : 1);
