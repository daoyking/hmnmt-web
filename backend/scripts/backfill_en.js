// 回填产品英文文案：从 /tmp/sum_*.txt 文档摘要中抽取
//   - Main Application Fields  -> application_en
//   - Packaging Specifications -> packaging_en
// 写入 products 表对应列（按产品型号 name 匹配）。幂等、可重复执行。
//
// 用法（在 backend/ 目录）：
//   node scripts/backfill_en.js --dry     # 仅打印抽取结果，不写库
//   node scripts/backfill_en.js           # 写库
//
// 说明：摘要为自由文本，抽取为启发式；跑完请用 --dry 核对抽样，必要时人工修正。

const fs = require('fs');
const path = require('path');
const { db, init } = require(path.join(__dirname, '..', 'db'));

const SUM_FILES = [
  '/tmp/sum_resin.txt',
  '/tmp/sum_diluent.txt',
  '/tmp/sum_amine.txt',
  '/tmp/sum_catalyst.txt',
  '/tmp/sum_curing.txt',
];

// 截取从 marker 之后到下一个段落边界之间的英文文本
function extractAfter(text, marker, stopMarkers) {
  const idx = text.indexOf(marker);
  if (idx < 0) return '';
  const start = idx + marker.length;
  let end = text.length;
  for (const m of stopMarkers) {
    const i = text.indexOf(m, start);
    if (i > start && i < end) end = i;
  }
  let chunk = text.slice(start, end).trim();
  // 去掉可能残留的中文冒号行/前缀
  chunk = chunk.replace(/^[:：\s]+/, '');
  // 只保留含英文字母的内容；若整段无英文则视为未抽到
  if (!/[A-Za-z]{3,}/.test(chunk)) return '';
  return chunk;
}

function buildEnMap() {
  const map = {};
  for (const f of SUM_FILES) {
    if (!fs.existsSync(f)) {
      console.log('[skip] 找不到', f);
      continue;
    }
    const txt = fs.readFileSync(f, 'utf8');
    // 以产品型号（大写字母+数字，如 HM128 / HM-207 / DMP-30）切分块
    const lines = txt.split('\n');
    let cur = null;
    const blocks = {};
    const codeRe =
      /^(HM[\w-]*\d+|DMP-?\d+|苄基二甲胺|十二烷基酚|己二胺|戊二胺|[A-Z]{2,}\d[\w-]*)\b/;
    for (const line of lines) {
      const m = line.match(codeRe);
      if (m && /^[A-Za-z\u4e00-\u9fa5]/.test(line.trim())) {
        cur = m[1];
        blocks[cur] = blocks[cur] || '';
      }
      if (cur) blocks[cur] += line + '\n';
    }
    for (const code in blocks) {
      const b = blocks[code];
      const appEn = extractAfter(b, 'Main Application Fields', [
        'Packaging Specifications',
        '包装规格',
        '技术指标',
        'English Name',
      ]);
      const packEn = extractAfter(b, 'Packaging Specifications', [
        '主要应用领域',
        'Main Application',
        '技术指标',
        'English Name',
      ]);
      if (appEn || packEn) {
        map[code] = { application_en: appEn, packaging_en: packEn };
      }
    }
  }
  return map;
}

function main() {
  const dry = process.argv.includes('--dry');
  init();
  // 确保列存在
  ['application_en', 'packaging_en'].forEach((c) => {
    try {
      db.prepare(`ALTER TABLE products ADD COLUMN ${c} TEXT`).run();
    } catch (e) {}
  });
  const enMap = buildEnMap();
  const rows = db
    .prepare('SELECT id, name, name_en, application_en, packaging_en FROM products')
    .all();
  let matched = 0,
    updated = 0,
    failed = 0;
  const samples = [];
  for (const r of rows) {
    const key = (r.name || '').trim();
    const hit = enMap[key] || (r.name_en && enMap[r.name_en.trim()]);
    if (!hit) {
      failed++;
      continue;
    }
    matched++;
    const appEn = hit.application_en || r.application_en || '';
    const packEn = hit.packaging_en || r.packaging_en || '';
    if (dry) {
      samples.push({ name: r.name, appEn: appEn.slice(0, 80), packEn: packEn.slice(0, 80) });
      continue;
    }
    db.prepare('UPDATE products SET application_en = ?, packaging_en = ? WHERE id = ?').run(
      appEn,
      packEn,
      r.id,
    );
    updated++;
  }
  console.log(
    `[backfill] DB 产品数 ${rows.length} | 摘要命中 ${matched} | 待更新 ${updated} | 未命中 ${failed}`,
  );
  if (dry) {
    console.log('--- 抽样（前 12 条）---');
    samples
      .slice(0, 12)
      .forEach((s) => console.log(`* ${s.name}\n  appEn: ${s.appEn}\n  packEn: ${s.packEn}`));
  } else {
    console.log('[backfill] 完成写入。');
  }
}

main();
