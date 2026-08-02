#!/usr/bin/env node
/**
 * 将原站静态打包字典(hm_dict.json)中 HM 系列的内容，安全回填到 products_full.json。
 * 数据链路：products_full.json 的 `specs` 数组(元素 {label,unit,value})
 *           -> import 时 JSON.stringify 写入 DB 的 specs_json 列
 *           -> 前端 ProductSeriesTable / ProductDetailPanel 读取展示。
 * 因此规格增强必须合并进 `specs` 数组，而非 specs_json。
 *
 * 安全策略（避免用更差内容覆盖好内容）：
 *   1) description : 现有为空 或 原站 Content 显著更长(>1.2倍 且 >60字) -> 用原站
 *   2) application : 同上，用 MainApplicationFields* / Application
 *   3) packaging   : 现有为空 且 原站有 PackagingSpecifications -> 填充
 *   4) specs 增强  : 原站短值型规格字段(分子量/粘度/活泼氢当量/外观...)合并进 specs 数组(只补缺失 label)
 * 默认 --dry 预览；--apply 才写回 products_full.json（并备份）。
 */
const fs = require('fs');
const path = require('path');

const ROOT = '/Users/jindy/WorkBuddy/湖北鸿萌新材料公司网站/backend';
const DICT = '/tmp/hm_dict.json';
const OURS = path.join(ROOT, 'products_full.json');
const dry = !process.argv.includes('--apply');

const dict = JSON.parse(fs.readFileSync(DICT, 'utf8'));
// 按型号数字聚合原站字段（原站 key 形如 HM230 / HM230Content / HM230MolecularWeight）
const P = {};
for (const [k, v] of Object.entries(dict)) {
  const m = k.match(/^HM(\d+)(.*)$/);
  if (m) {
    const num = m[1];
    const field = m[2] || 'name';
    if (!P[num]) P[num] = { f: {} };
    P[num].f[field] = v;
  }
}

// 规格字段白名单：原站驼峰 -> 中文 label（只取"短值"，长文不进规格表）
const SPEC_MAP = {
  MolecularWeight: '分子量',
  Appearance: '外观',
  ActiveHydrogenEquivalent: '活泼氢当量',
  Viscosity: '粘度',
  AminoValue: '胺值',
  AmineValue: '胺值',
  Color: '色度',
  FlashPoint: '闪点',
  Density: '密度',
  RefractiveIndex: '折射率',
  HydroxylValue: '羟值',
  EpoxyValue: '环氧值',
  EEW: '环氧当量',
};
const SPEC_MAXLEN = 60;

const ours = JSON.parse(fs.readFileSync(OURS, 'utf8'));
const changes = [];
const specAdds = [];

function pick(arr) {
  return (arr.find((x) => x && String(x).trim()) || '').trim();
}

for (const o of ours) {
  const mm = (o.name || '').match(/HM-?(\d+)/i);
  if (!mm) continue;
  const num = mm[1];
  const src = P[num];
  if (!src) continue;
  const f = src.f;

  const curDesc = (o.description || '').trim();
  const curApp = (o.application || '').trim();
  const curPack = (o.packaging || '').trim();

  const newDesc = pick([f.Content]);
  const newApp = pick([f.MainApplicationFieldsContent, f.MainApplicationFields, f.Application]);
  const newPack = pick([f.PackagingSpecifications]);

  // description
  if (
    newDesc &&
    (curDesc.length === 0 || (newDesc.length > curDesc.length * 1.2 && newDesc.length > 60))
  ) {
    if (newDesc !== curDesc) {
      changes.push({
        name: o.name,
        field: 'description',
        from: curDesc.length,
        to: newDesc.length,
        preview: newDesc.slice(0, 80),
      });
      o.description = newDesc;
    }
  }
  // application
  if (
    newApp &&
    (curApp.length === 0 || (newApp.length > curApp.length * 1.2 && newApp.length > 40))
  ) {
    if (newApp !== curApp) {
      changes.push({
        name: o.name,
        field: 'application',
        from: curApp.length,
        to: newApp.length,
        preview: newApp.slice(0, 80),
      });
      o.application = newApp;
    }
  }
  // packaging (only fill when empty)
  if (newPack && curPack.length === 0) {
    changes.push({
      name: o.name,
      field: 'packaging',
      from: 0,
      to: newPack.length,
      preview: newPack.slice(0, 80),
    });
    o.packaging = newPack;
  }

  // specs 增强：合并进 specs 数组（元素 {label, unit, value}）
  const specs = Array.isArray(o.specs) ? o.specs.slice() : [];
  const added = [];
  for (const [k, label] of Object.entries(SPEC_MAP)) {
    const v = f[k];
    if (v == null) continue;
    const sv = String(v).trim();
    if (!sv || sv.length > SPEC_MAXLEN) continue;
    if (!specs.find((s) => s && s.label === label)) {
      specs.push({ label, unit: '', value: sv });
      added.push(label);
    }
  }
  if (added.length) {
    o.specs = specs;
    specAdds.push({ name: o.name, added });
  }
  // 清除上一版误写的 specs_json 字段（如有）
  if ('specs_json' in o) delete o.specs_json;
}

console.log(`模式: ${dry ? 'DRY-RUN (不写文件)' : 'APPLY (将写回)'}`);
console.log(`描述/应用/包装 改动: ${changes.length} 处`);
for (const c of changes) {
  console.log(`  [${c.field}] ${c.name}: ${c.from}字 -> ${c.to}字 | ${c.preview}…`);
}
console.log(`\n规格(specs数组)新增字段: ${specAdds.length} 个产品`);
for (const s of specAdds) {
  console.log(`  ${s.name}: +${s.added.join(', ')}`);
}

if (!dry) {
  const bak = OURS + '.bak-' + Date.now();
  fs.copyFileSync(OURS, bak);
  fs.writeFileSync(OURS, JSON.stringify(ours, null, 2));
  console.log(`\n已写回 ${OURS}（备份: ${bak}）`);
} else {
  console.log('\n(DRY-RUN) 未做任何修改。加 --apply 实际写入。');
}
