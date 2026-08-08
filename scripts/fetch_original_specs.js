#!/usr/bin/env node
/**
 * scripts/fetch_original_specs.js
 *
 * 湖北鸿萌新材料网站 — 从原站 hmnmt.com 后端拉取产品规格真值并回填本地数据库。
 *
 * 背景：
 *   - backend/products_full.json + backend/site.db 已与原站 1:1 对齐（120 款）。
 *   - 其中 ~80 款的「数值型规格」（环氧当量/粘度/总氯/无机氯/可水解氯/水份…）
 *     目前为 best-effort 沿用值，specs_json 内逐条标记 source:'best-effort' + pending_verification:true。
 *   - 本脚本调用原站 RuoYi-Vue 风格接口 /prod-api/product/list（及单产品详情兜底），
 *     把真值按「标签匹配」回填到对应 specs_json 项的 value，并把成功取到真值的条目
 *     改为 source:'original'、删除 pending_verification。
 *
 * 用法：
 *   # 推荐（联网环境，真实写盘）
 *   node scripts/fetch_original_specs.js
 *
 *   # 试跑前 3 款，只打印计划变更，不写盘
 *   node scripts/fetch_original_specs.js --dry-run --limit=3
 *
 *   # 全量重跑（已 original 的条目也重新拉取覆盖）
 *   node scripts/fetch_original_specs.js --force
 *
 *   # 自定义原站地址 / API 前缀（默认 https://hmnmt.com + /prod-api）
 *   node scripts/fetch_original_specs.js --base=https://api.hmnmt.com --api-prefix=/prod-api
 *
 *   # 原站若需 Bearer token（公开接口一般不需要）
 *   node scripts/fetch_original_specs.js --token=xxxx
 *
 * 退出码：
 *   0 = 正常结束（含「网络不可达，请在联网环境运行」的优雅退出）
 *   1 = 未捕获异常
 *   2 = 参数错误 / 数据文件缺失
 *
 * 依赖：仅 Node 内置（https/http/fs/path + node:sqlite）。
 *       使用托管 node 22.22.2：/Users/jindy/.workbuddy/binaries/node/versions/22.22.2/bin/node
 *       （项目 package.json 为 ESM，脚本使用 import 语法；运行需 --experimental-sqlite）
 */

'use strict';

import https from 'node:https';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

// ---------- 路径常量 ----------
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..');
const PRODUCTS_JSON = path.join(PROJECT_ROOT, 'backend', 'products_full.json');
const SITE_DB = path.join(PROJECT_ROOT, 'backend', 'site.db');

// ---------- 默认配置 ----------
const DEFAULTS = {
  base: 'https://hmnmt.com',
  apiPrefix: '/prod-api',
  limit: 0, // 0 = 全量
  force: false,
  dryRun: false,
  token: '',
  timeoutMs: 15000,
  pageSize: 200,
  maxPages: 5,
};

// ---------- 中英标签映射 ----------
// 原站接口可能返回中文标签（与本地一致）或英文驼峰键，统一映射到本地中文 label。
const EN_TO_ZH = {
  appearance: '外观',
  color: '色度',
  colorvalue: '色值',
  epoxyequivalent: '环氧当量',
  viscosity: '粘度',
  totalchlorine: '总氯',
  inorganicchlorine: '无机氯',
  hydrolyzablechlorine: '可水解氯',
  hydrolysischlorine: '可水解氯',
  moisture: '水份',
  moisturecontent: '水份',
  watercontent: '水份',
  molecularweight: '分子量',
  molecularformula: '分子式',
  activehydrogenequivalent: '活泼氢当量',
  activehydrogenequivalentweight: '活泼氢当量',
  aminevalue: '胺值',
  totalaminevalue: '总胺值',
  primaryamineratio: '伯胺率',
  boilingpoint: '沸点',
  meltingpoint: '熔点',
  density: '密度',
  purity: '纯度',
  solubility: '溶解性',
  functionality: '官能度',
  reactivity: '反应活性',
  toxicity: '毒性',
  cas: 'CAS',
  chemicalname: '化学名称',
};

// 本地 specs_json 中常见 label 的归一化别名（同义不同写法合并）
const ZH_ALIASES = {
  水分: '水份',
  含水率: '水份',
  环氧值: '环氧当量',
  粘度25c: '粘度',
  '粘度(25℃)': '粘度',
  '粘度（25℃）': '粘度',
};

// ---------- 工具函数 ----------
function log(...a) {
  console.log(...a);
}
function warn(...a) {
  console.warn('  ⚠️', ...a);
}
function ok(...a) {
  console.log('  ✅', ...a);
}
function skip(...a) {
  console.log('  ⏭️', ...a);
}

/** 把任意标签归一化为本地中文 label（小写、去空格/标点）。 */
function normalizeLabel(s) {
  if (s == null) return '';
  const str = String(s).trim();
  if (!str) return '';
  // 直接中文命中
  if (ZH_ALIASES[str]) return ZH_ALIASES[str];
  // 英文驼峰 / 下划线 / 空格 → 小写去分隔符
  const key = str.toLowerCase().replace(/[\s_-]+/g, '');
  if (EN_TO_ZH[key]) return EN_TO_ZH[key];
  // 原样返回（用于直接中文匹配）
  return str;
}

/** 归一化产品名用于匹配（大写、去连字符/空格/括号注音）。 */
function normalizeName(s) {
  if (s == null) return '';
  return String(s)
    .toUpperCase()
    .replace(/[\s\-_]+/g, '')
    .replace(/[（(].*?[）)]/g, '')
    .replace(/^-+|-+$/g, '');
}

/** HTTPS / HTTP GET，返回 {status, headers, body}。 */
function httpGet(url, { timeoutMs = 15000, token = '' } = {}) {
  return new Promise((resolve) => {
    const u = new URL(url);
    const lib = u.protocol === 'https:' ? https : http;
    const headers = {
      Accept: 'application/json,text/plain,*/*',
      'User-Agent': 'hmnmt-specfetch/1.0',
    };
    if (token) headers.Authorization = 'Bearer ' + token;
    const req = lib.get(u, { headers, timeout: timeoutMs }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        const body = Buffer.concat(chunks).toString('utf8');
        resolve({ status: res.statusCode, headers: res.headers, body });
      });
    });
    req.on('timeout', () => {
      req.destroy(new Error('request timeout'));
    });
    req.on('error', (err) => {
      resolve({ status: 0, headers: {}, body: '', error: err.message });
    });
  });
}

/** 安全 JSON 解析。 */
function safeJson(s) {
  if (!s) return null;
  try {
    return JSON.parse(s);
  } catch {
    return null;
  }
}

// ---------- 参数解析 ----------
function parseArgs(argv) {
  const cfg = { ...DEFAULTS };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--base=')) cfg.base = a.slice('--base='.length);
    else if (a.startsWith('--api-prefix=')) cfg.apiPrefix = a.slice('--api-prefix='.length);
    else if (a.startsWith('--limit=')) cfg.limit = parseInt(a.slice('--limit='.length), 10) || 0;
    else if (a === '--force') cfg.force = true;
    else if (a === '--dry-run') cfg.dryRun = true;
    else if (a.startsWith('--token=')) cfg.token = a.slice('--token='.length);
    else if (a === '-h' || a === '--help') {
      printHelp();
      process.exit(0);
    } else {
      console.error('未知参数:', a);
      process.exit(2);
    }
  }
  return cfg;
}

function printHelp() {
  console.log(`
fetch_original_specs.js — 从原站 hmnmt.com 拉取产品规格真值并回填本地数据库

用法:
  node scripts/fetch_original_specs.js [options]

选项:
  --base=<url>          原站根域名（默认 ${DEFAULTS.base}）
                        注：若 /prod-api 在独立 API 主机，可用 --base=https://api.hmnmt.com
  --api-prefix=<path>   API 前缀（默认 ${DEFAULTS.apiPrefix}）
  --limit=<N>           只处理前 N 款产品（默认 0 = 全量）
  --force               强制重拉已 source:'original' 的条目（默认跳过）
  --dry-run             只打印计划变更，不写盘
  --token=<bearer>      若原站接口需鉴权，附加 Authorization: Bearer <token>
  -h, --help            显示本帮助

示例:
  node scripts/fetch_original_specs.js --dry-run --limit=3
  node scripts/fetch_original_specs.js --base=https://api.hmnmt.com
  node scripts/fetch_original_specs.js --force
`);
}

// ---------- 数据加载 ----------
function loadProducts() {
  if (!fs.existsSync(PRODUCTS_JSON)) {
    console.error('找不到产品数据文件:', PRODUCTS_JSON);
    process.exit(2);
  }
  const raw = fs.readFileSync(PRODUCTS_JSON, 'utf8');
  const arr = JSON.parse(raw);
  if (!Array.isArray(arr)) {
    console.error('products_full.json 应为数组');
    process.exit(2);
  }
  return arr;
}

// ---------- 原站接口 ----------
/**
 * 探测原站 API 可用性。
 * 优先用 /product/list?pageSize=1 直接试探（业务接口），失败则尝试 /captchaImage。
 * 返回 { ok, status, sample } 其中 sample 为列表首条原始行（便于诊断字段结构）。
 */
async function probeApi(cfg) {
  const listUrl = `${cfg.base}${cfg.apiPrefix}/product/list?pageNum=1&pageSize=1`;
  log('[probe] 探测列表接口:', listUrl);
  const r = await httpGet(listUrl, { timeoutMs: cfg.timeoutMs, token: cfg.token });
  if (r.error || r.status === 0) {
    return { ok: false, status: 0, error: r.error || 'connection failed', sample: null };
  }
  const ct = r.headers['content-type'] || '';
  if (r.status === 200 && ct.includes('json')) {
    const j = safeJson(r.body);
    if (j && j.code === 200 && Array.isArray(j.rows)) {
      return { ok: true, status: 200, sample: j.rows[0] || null, total: j.total || 0 };
    }
    // 可能是其它合法 JSON（如未授权）
    return {
      ok: false,
      status: 200,
      error: `unexpected payload: code=${j && j.code}, msg=${j && j.msg}`,
      sample: null,
    };
  }
  return {
    ok: false,
    status: r.status,
    error: `HTTP ${r.status} ct=${ct.slice(0, 40)}`,
    sample: null,
  };
}

/**
 * 分页拉取全量产品列表。
 * 返回 rows 数组（可能为空）。
 */
async function fetchAllProducts(cfg) {
  const rows = [];
  for (let page = 1; page <= cfg.maxPages; page++) {
    const url = `${cfg.base}${cfg.apiPrefix}/product/list?pageNum=${page}&pageSize=${cfg.pageSize}`;
    log('[fetch] 第', page, '页:', url);
    const r = await httpGet(url, { timeoutMs: cfg.timeoutMs, token: cfg.token });
    if (r.error || r.status !== 200) {
      warn(`第 ${page} 页拉取失败: ${r.error || 'HTTP ' + r.status}`);
      break;
    }
    const j = safeJson(r.body);
    if (!j || j.code !== 200 || !Array.isArray(j.rows)) {
      warn(`第 ${page} 页返回异常: code=${j && j.code}, msg=${j && j.msg}`);
      break;
    }
    rows.push(...j.rows);
    const total = j.total || rows.length;
    log(`  本页 ${j.rows.length} 条，累计 ${rows.length} / 接口声明 total=${total}`);
    if (rows.length >= total || j.rows.length === 0) break;
  }
  return rows;
}

/**
 * 单产品详情兜底：当列表行未携带 specs 时，尝试 GET /product/{id} 或 /product/getInfo/{id}。
 * 返回详情对象（可能为 null）。
 */
async function fetchProductDetail(cfg, id) {
  for (const suffix of [`/product/${id}`, `/product/getInfo/${id}`, `/website/product/${id}`]) {
    const url = `${cfg.base}${cfg.apiPrefix}${suffix}`;
    const r = await httpGet(url, { timeoutMs: cfg.timeoutMs, token: cfg.token });
    if (r.error || r.status !== 200) continue;
    const j = safeJson(r.body);
    if (j && j.code === 200 && j.data) return j.data;
  }
  return null;
}

// ---------- 规格提取 ----------
/**
 * 从一行 API 数据里抽取规格数组。
 * 兼容多种字段名与格式：specsJson / specs / specList / productSpec / technicalData / parameters。
 * 返回 [{label, value, unit?}] 数组（可能为空）。
 */
function extractSpecsFromRow(row) {
  if (!row || typeof row !== 'object') return [];
  const candidates = [
    'specsJson',
    'specs_json',
    'specs',
    'specList',
    'spec_list',
    'productSpec',
    'product_spec',
    'technicalData',
    'technical_data',
    'parameters',
    'techParams',
    'tech_params',
    'specifications',
  ];
  for (const k of candidates) {
    let v = row[k];
    if (v == null || v === '') continue;
    if (typeof v === 'string') {
      v = safeJson(v);
      if (!v) continue;
    }
    if (Array.isArray(v)) {
      const mapped = v
        .map((it) => ({
          label: it.label || it.name || it.key || it.item || '',
          value: it.value != null ? String(it.value) : '',
          unit: it.unit || '',
        }))
        .filter((it) => it.label && it.value);
      if (mapped.length) return mapped;
    } else if (typeof v === 'object') {
      // 平铺对象：{Appearance:'xxx', EpoxyEquivalent:'184-190', ...}
      const mapped = Object.entries(v)
        .map(([label, value]) => ({ label, value: value != null ? String(value) : '', unit: '' }))
        .filter((it) => it.value);
      if (mapped.length) return mapped;
    }
  }
  return [];
}

/**
 * 把原站规格数组按「标签匹配」对齐到本地 specs_json。
 * @param {Array} localSpecs 本地 specs_json 数组（会被原地修改 value/source/pending_verification）
 * @param {Array} remoteSpecs 原站规格数组 [{label,value,unit?}]
 * @returns {Array} 变更记录 [{index, label, oldValue, newValue}]
 */
function mergeSpecs(localSpecs, remoteSpecs) {
  if (!Array.isArray(localSpecs) || !Array.isArray(remoteSpecs)) return [];
  // 远端按归一化 label 建索引（首次出现优先，避免被覆盖）
  const remoteMap = new Map();
  for (const rs of remoteSpecs) {
    const nk = normalizeLabel(rs.label);
    if (!nk) continue;
    if (!remoteMap.has(nk)) remoteMap.set(nk, rs);
  }
  const changes = [];
  localSpecs.forEach((ls, idx) => {
    const nk = normalizeLabel(ls.label);
    const rs = remoteMap.get(nk);
    if (!rs) return;
    const newValue = String(rs.value).trim();
    if (!newValue) return;
    // 原值与远端值一致（去前后空格）则只更新 source 标记
    const oldValue = String(ls.value ?? '').trim();
    changes.push({
      index: idx,
      label: ls.label,
      oldValue,
      newValue,
      sameValue: oldValue === newValue,
    });
    // 写回
    ls.value = newValue;
    if (rs.unit && !ls.unit) ls.unit = rs.unit;
    ls.source = 'original';
    delete ls.pending_verification;
  });
  return changes;
}

// ---------- 名称匹配 ----------
/**
 * 在远端 rows 里找出与本地 product 名称最匹配的行。
 * 优先精确归一化匹配；其次本地名是远端名的子串（或反之）。
 */
function matchRemoteRow(localName, remoteRows) {
  const ln = normalizeName(localName);
  if (!ln) return null;
  // 1) 精确
  for (const r of remoteRows) {
    const candidates = [r.name, r.productName, r.productNameCn, r.title, r.cnName, r.nameCn];
    for (const c of candidates) {
      if (c && normalizeName(c) === ln) return r;
    }
  }
  // 2) 本地名包含远端名（或反之），且长度 >=3 避免误命中
  for (const r of remoteRows) {
    const candidates = [r.name, r.productName, r.productNameCn, r.title];
    for (const c of candidates) {
      const cn = normalizeName(c);
      if (cn.length >= 3 && (ln.includes(cn) || cn.includes(ln))) return r;
    }
  }
  return null;
}

// ---------- 写回 ----------
function backupFiles(ts) {
  const jBak = `${PRODUCTS_JSON}.bak-specfetch-${ts}`;
  fs.copyFileSync(PRODUCTS_JSON, jBak);
  const dBak = `${SITE_DB}.bak-specfetch-${ts}`;
  if (fs.existsSync(SITE_DB)) fs.copyFileSync(SITE_DB, dBak);
  return { jBak, dBak };
}

function writeProductsJson(arr) {
  fs.writeFileSync(PRODUCTS_JSON, JSON.stringify(arr, null, 2), 'utf8');
}

function syncToDb(arr) {
  const db = new DatabaseSync(SITE_DB);
  db.exec('PRAGMA journal_mode = WAL');
  // products_full.json 不含 id 字段，按 name 匹配 DB 行（name 在 DB 内唯一）
  const stmt = db.prepare('UPDATE products SET specs_json=? WHERE name=?');
  let updated = 0;
  db.prepare('BEGIN').run();
  try {
    for (const p of arr) {
      if (!p.name) continue;
      const specs = Array.isArray(p.specs) ? p.specs : [];
      const info = stmt.run(JSON.stringify(specs), p.name);
      if (info.changes > 0) updated += 1;
    }
    db.prepare('COMMIT').run();
  } catch (e) {
    db.prepare('ROLLBACK').run();
    throw e;
  } finally {
    db.close();
  }
  return updated;
}

/** 从 DB 读取 name → id 映射，便于日志展示。 */
function loadNameIdMap() {
  if (!fs.existsSync(SITE_DB)) return new Map();
  try {
    const db = new DatabaseSync(SITE_DB);
    const rows = db.prepare('SELECT id, name FROM products').all();
    db.close();
    return new Map(rows.map((r) => [r.name, r.id]));
  } catch {
    return new Map();
  }
}

// ---------- 主流程 ----------
async function main() {
  const cfg = parseArgs(process.argv.slice(2));
  log('=== fetch_original_specs ===');
  log('配置:', JSON.stringify({ ...cfg, token: cfg.token ? '***' : '' }));
  log('数据源: products_full.json =', PRODUCTS_JSON);
  log('数据库: site.db =', SITE_DB);
  log('');

  // 1. 加载本地数据
  const products = loadProducts();
  const nameIdMap = loadNameIdMap();
  log(`本地产品总数: ${products.length}（DB name→id 映射 ${nameIdMap.size} 条）`);

  // 2. 筛选待处理目标
  const targets = products.filter((p) => {
    if (!Array.isArray(p.specs) || p.specs.length === 0) return false;
    if (cfg.force) return true;
    // 默认仅处理含 best-effort 条目的产品
    return p.specs.some((s) => s.source !== 'original');
  });
  log(`待处理目标: ${targets.length} 款（${cfg.force ? '强制重拉' : '仅 best-effort'}）`);

  const sliced = cfg.limit > 0 ? targets.slice(0, cfg.limit) : targets;
  if (cfg.limit > 0) log(`--limit=${cfg.limit}：实际处理 ${sliced.length} 款`);

  if (sliced.length === 0) {
    log('没有需要处理的产品，结束。');
    return;
  }

  // 3. 探测原站 API
  log('');
  log('--- 原站接口探测 ---');
  const probe = await probeApi(cfg);
  if (!probe.ok) {
    log('');
    log('❗ 无法连接原站接口 / 接口返回异常');
    log('  base        =', cfg.base);
    log('  apiPrefix   =', cfg.apiPrefix);
    log('  列表端点    =', `${cfg.base}${cfg.apiPrefix}/product/list?pageNum=1&pageSize=N`);
    log('  错误        =', probe.error || `HTTP ${probe.status}`);
    log('');
    log('本沙箱网络不可达 hmnmt.com 已是已知现象；请在能访问 hmnmt.com 的联网环境执行：');
    log(`  node scripts/fetch_original_specs.js${cfg.dryRun ? ' --dry-run' : ''}`);
    log('');
    log('Dry-run 计划（未联网，无法拿到真值，仅打印将请求的产品清单）：');
    sliced.forEach((p, i) => {
      const beCount = (p.specs || []).filter((s) => s.source !== 'original').length;
      const dbId = nameIdMap.get(p.name);
      log(`  [${i + 1}] dbId=${dbId ?? '-'} name=${p.name} 待回填条目=${beCount}`);
    });
    log('');
    log(
      `汇总：计划请求 ${sliced.length} 款产品；写盘=${cfg.dryRun ? '否(dry-run)' : '是'}；本次因网络未实际写盘。`,
    );
    return;
  }

  log(`✅ 接口可用，HTTP ${probe.status}，列表 total=${probe.total ?? '?'}`);
  if (probe.sample) {
    log('样例行字段:', Object.keys(probe.sample).join(', '));
  }

  // 4. 拉取全量列表
  log('');
  log('--- 拉取全量产品列表 ---');
  const remoteRows = await fetchAllProducts(cfg);
  log(`远端共拉取 ${remoteRows.length} 行`);

  // 5. 逐产品匹配 + 回填
  log('');
  log('--- 逐产品回填 ---');
  const summary = { success: 0, skipped: 0, failed: 0, totalChanges: 0 };
  const changeLog = [];

  for (let i = 0; i < sliced.length; i++) {
    const p = sliced[i];
    const dbId = nameIdMap.get(p.name) ?? p.id;
    const prefix = `[${i + 1}/${sliced.length}] id=${dbId ?? '-'} ${p.name}`;

    // 已全为 original 且未 --force → 跳过
    if (!cfg.force && (p.specs || []).every((s) => s.source === 'original')) {
      skip(`${prefix} → 全部 original，跳过`);
      summary.skipped += 1;
      continue;
    }

    const row = matchRemoteRow(p.name, remoteRows);
    if (!row) {
      warn(`${prefix} → 远端无匹配`);
      summary.failed += 1;
      continue;
    }

    let remoteSpecs = extractSpecsFromRow(row);
    // 列表行若无 specs，尝试详情兜底
    if (remoteSpecs.length === 0 && row.id != null) {
      const detail = await fetchProductDetail(cfg, row.id);
      if (detail) {
        remoteSpecs = extractSpecsFromRow(detail);
      }
    }

    if (remoteSpecs.length === 0) {
      warn(`${prefix} → 远端无规格字段（匹配行 id=${row.id}）`);
      summary.failed += 1;
      continue;
    }

    const changes = mergeSpecs(p.specs, remoteSpecs);
    if (changes.length === 0) {
      warn(`${prefix} → 标签未对齐（远端 ${remoteSpecs.length} 条均未匹配本地 label）`);
      summary.failed += 1;
      continue;
    }

    ok(`${prefix} → 命中 ${changes.length}/${(p.specs || []).length} 条`);
    changes.forEach((c) => {
      const flag = c.sameValue ? '值一致仅更新标记' : '值更新';
      log(
        `     · ${c.label}: ${JSON.stringify(c.oldValue)} → ${JSON.stringify(c.newValue)}  [${flag}]`,
      );
    });
    summary.success += 1;
    summary.totalChanges += changes.length;
    changeLog.push({ productId: dbId ?? null, name: p.name, changes });
  }

  // 6. 写回
  log('');
  log('--- 写回 ---');
  log(
    `汇总：成功 ${summary.success} / 跳过 ${summary.skipped} / 失败 ${summary.failed}；变更条目 ${summary.totalChanges}`,
  );

  if (cfg.dryRun) {
    log('dry-run 模式：不写盘。');
    log('');
    log('计划变更明细（编码 → 标签 → 旧值 → 新值）：');
    changeLog.forEach((cl) => {
      log(`  #${cl.productId} ${cl.name}`);
      cl.changes.forEach((c) => {
        log(`    ${c.label}: ${JSON.stringify(c.oldValue)} → ${JSON.stringify(c.newValue)}`);
      });
    });
    return;
  }

  if (summary.totalChanges === 0) {
    log('无变更，跳过写盘。');
    return;
  }

  const ts = Date.now();
  const { jBak, dBak } = backupFiles(ts);
  log(`已备份: ${path.basename(jBak)} / ${path.basename(dBak)}`);

  writeProductsJson(products);
  log(`已写入: ${path.basename(PRODUCTS_JSON)}`);

  let dbUpdated = 0;
  try {
    dbUpdated = syncToDb(products);
    log(`已同步 DB: products 表 specs_json 更新 ${dbUpdated} 行`);
  } catch (e) {
    warn('DB 同步失败:', e.message);
    warn('JSON 已写盘，可手动执行 backend/scripts/sync_products_to_db.js 修复');
  }

  log('');
  log('=== 完成 ===');
  log(
    '后续验证：重启后端 → 访问 http://localhost:3001/api/site/full → 检查 products[*].specs_json',
  );
}

main().catch((e) => {
  console.error('[FATAL]', e && e.stack ? e.stack : e);
  process.exit(1);
});
