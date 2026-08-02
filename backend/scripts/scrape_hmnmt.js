#!/usr/bin/env node
/**
 * 抓取原站 hmnmt.com 产品中心全量数据（若依 RuoYi-Vue API）
 * 用法：node scrape_hmnmt.js
 * 依赖：Node 18+（内置 fetch），无第三方依赖
 *
 * 行为：
 *  1. 探测 api.hmnmt.com/prod-api 是否可用（验证码接口返回 JSON 即视为可用）
 *  2. 分页拉取 /prod-api/product/list 全量产品
 *  3. 字段归一映射到本地 products 表结构，并把原始行一并保留便于人工核对
 *  4. 写出 backend/scraped_products.json（不直接写库，先作为比对源）
 *
 * 退出码：0=成功抓取 2=后端暂不可用（502 等）3=接口返回异常
 */

const path = require('path');
const fs = require('fs');

const BASE = 'http://api.hmnmt.com/prod-api';
const baseDir = path.dirname(require.main.filename);
const OUT = path.resolve(baseDir, '..', 'scraped_products.json');

function log(...a) {
  console.log('[scrape]', ...a);
}

async function checkApi() {
  try {
    const r = await fetch(`${BASE}/captchaImage`, { headers: { Accept: 'application/json' } });
    const ct = r.headers.get('content-type') || '';
    if (r.ok && ct.includes('json')) {
      log('API 可用', r.status, ct);
      return true;
    }
    log('API 暂不可用', r.status, ct);
    return false;
  } catch (e) {
    log('API 探测异常', e.message);
    return false;
  }
}

async function fetchList(pageNum, pageSize) {
  const url = `${BASE}/product/list?pageNum=${pageNum}&pageSize=${pageSize}`;
  const r = await fetch(url, { headers: { Accept: 'application/json' } });
  return r.json().catch(() => null);
}

// 多键取值：若依生成实体多为驼峰，兼容下划线写法
function pick(obj, keys) {
  for (const k of keys) {
    const v = obj[k];
    if (v !== undefined && v !== null && v !== '') return v;
  }
  return '';
}

function mapRow(row) {
  const specsRaw = pick(row, ['specsJson', 'specs_json', 'specs', 'productSpec', 'specList']);
  let specs = [];
  try {
    specs =
      typeof specsRaw === 'string' ? JSON.parse(specsRaw) : Array.isArray(specsRaw) ? specsRaw : [];
  } catch {
    /* ignore */
  }

  const tagsRaw = pick(row, ['tags', 'tag']);
  let tags = [];
  try {
    tags =
      typeof tagsRaw === 'string'
        ? tagsRaw
            .split(/[,，]/)
            .map((s) => s.trim())
            .filter(Boolean)
        : Array.isArray(tagsRaw)
          ? tagsRaw
          : [];
  } catch {
    /* ignore */
  }

  return {
    rawId: pick(row, ['id', 'productId']),
    category: pick(row, ['category', 'productCategory', 'categoryName']),
    name: pick(row, ['name', 'productName', 'productNameCn']),
    name_en: pick(row, ['nameEn', 'productEnName', 'ename', 'productNameEn']),
    sub_series: pick(row, ['subSeries', 'sub_series', 'subseries', 'subCategory']),
    chemical_name: pick(row, ['chemicalName', 'chemical_name']),
    molecular_formula: pick(row, ['molecularFormula', 'molecular_formula', 'formula']),
    cas: pick(row, ['cas', 'casNo', 'casNumber']),
    specs_json: specs,
    application: pick(row, ['application', 'mainApplication', 'applicationFields']),
    packaging: pick(row, ['packaging', 'packagingSpec', 'packageSpec']),
    application_en: pick(row, ['applicationEn', 'application_en']),
    packaging_en: pick(row, ['packagingEn', 'packaging_en']),
    description: pick(row, ['description', 'remark', 'productDesc']),
    description_en: pick(row, ['descriptionEn', 'description_en', 'remarkEn']),
    image: pick(row, ['image', 'img', 'picture', 'productImage']),
    tags_json: tags,
    sort: pick(row, ['sort', 'orderNum', 'seq']),
    _raw: row,
  };
}

async function main() {
  log('开始探测原站 API ...');
  const ok = await checkApi();
  if (!ok) {
    log('后端当前 502 / 不可用，暂不抓取（可稍后重试或等后端恢复）。');
    process.exit(2);
  }

  log('拉取产品列表 ...');
  const first = await fetchList(1, 100);
  if (!first || first.code !== 200 || !Array.isArray(first.rows)) {
    log('列表接口返回异常：', JSON.stringify(first).slice(0, 400));
    process.exit(3);
  }
  const total = first.total || first.rows.length;
  const rows = [...first.rows];
  let page = 2;
  while (rows.length < total && page <= 50) {
    const d = await fetchList(page, 100);
    if (!d || !Array.isArray(d.rows) || d.rows.length === 0) break;
    rows.push(...d.rows);
    page++;
  }
  log(`共获取 ${rows.length} 条（接口声明 total=${total}）`);

  const mapped = rows.map(mapRow);
  const out = {
    scrapedAt: new Date().toISOString(),
    source: BASE,
    total,
    count: mapped.length,
    products: mapped,
  };
  fs.writeFileSync(OUT, JSON.stringify(out, null, 2), 'utf8');
  log('已写出', OUT);

  // 简单统计，便于快速判断抓取质量
  const hasImg = mapped.filter((p) => p.image).length;
  const hasEn = mapped.filter((p) => p.name_en).length;
  const hasApp = mapped.filter((p) => p.application).length;
  log(
    `字段覆盖：image ${hasImg}/${mapped.length} · name_en ${hasEn}/${mapped.length} · application ${hasApp}/${mapped.length}`,
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
