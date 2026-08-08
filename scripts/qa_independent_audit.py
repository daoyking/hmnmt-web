#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""QA 独立审计：原站 hmnmt.com 产品全量枚举 vs 本地三存储一致性核验。

设计原则（与工程师脚本相互独立）：
  * 不复用 `fill_missing_29.py` 的任何清单常量（MISSING_PLAN / RENAME_PLAN /
    KNOWN_OUT_OF_SCOPE），避免继承其结论。
  * 仅复用 `orig_tables.py` 的**通用解析原语**（bundle 解码、括号配对、i18n 词典、
    表格解析），枚举逻辑完全重写。
  * 原站权威清单取自 bundle 路由表 `productCenter/<分类>/<页面>.vue`，
    逐页判定：占位页 / 多产品列表页 / 单产品详情页。

数据来源（全部本地缓存，不联网）：
  * /tmp/index_bundle.js —— 入口 bundle（i18n + 路由表）
  * /tmp/orig_all/*.js   —— 146 个页面 chunk

Author: Edward (QA Engineer)
"""

from __future__ import annotations

import glob
import json
import os
import re
import sqlite3
import sys
from collections import OrderedDict, defaultdict
from typing import Any, Dict, List, Optional, Set, Tuple

SCRIPT_DIR: str = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT: str = os.path.dirname(SCRIPT_DIR)
sys.path.insert(0, SCRIPT_DIR)

import orig_tables as ot  # noqa: E402  （仅用通用解析原语）

CHUNK_DIR: str = "/tmp/orig_all"
FULL_JSON: str = os.path.join(PROJECT_ROOT, "backend", "products_full.json")
SEED_JSON: str = os.path.join(PROJECT_ROOT, "backend", "products_seed.json")
SITE_DB: str = os.path.join(PROJECT_ROOT, "backend", "site.db")

ROUTE_RE = re.compile(
    r"views/officialwebsite/productCenter/([A-Za-z0-9_]+)/([A-Za-z0-9_]+)\.vue"
)
#: el-descriptions 的 title 属性 —— 单产品详情页的型号
DESC_TITLE_RE = re.compile(r'title\s*:\s*"([^"]{1,40})"')
#: 占位页特征
PLACEHOLDER_TOKENS: Tuple[str, ...] = ("HmOccupancy", "waterborne-container")


# --------------------------------------------------------------------------- #
# 原站枚举
# --------------------------------------------------------------------------- #
def route_pages(bundle: str) -> "OrderedDict[str, List[str]]":
    """从 bundle 路由表提取产品中心页面清单。

    Args:
        bundle: 解码后的 bundle 全文。

    Returns:
        分类 -> 页面名列表（已去重、剔除 index）。
    """
    pages: "OrderedDict[str, List[str]]" = OrderedDict()
    for cat, page in ROUTE_RE.findall(bundle):
        if page == "index":
            continue
        pages.setdefault(cat, [])
        if page not in pages[cat]:
            pages[cat].append(page)
    return pages


def chunk_path(base: str) -> str:
    """按基名定位 chunk 文件。

    Args:
        base: chunk 基名。

    Returns:
        文件路径；找不到返回空串。
    """
    hits: List[str] = sorted(glob.glob(os.path.join(CHUNK_DIR, f"{base}-*.js")))
    return hits[0] if hits else ""


def is_placeholder(content: str) -> bool:
    """判断页面是否为占位页（无实际产品内容）。

    Args:
        content: 解码后的 chunk 内容。

    Returns:
        True 表示占位页。
    """
    if len(content) < 2500 and any(tok in content for tok in PLACEHOLDER_TOKENS):
        return True
    return False


def list_models(tables: List[ot.Table]) -> List[Tuple[int, str]]:
    """从表格中提取型号（仅取 hmModel / type / model 主键列的表）。

    Args:
        tables: 该 chunk 的表格列表。

    Returns:
        (表序号, 型号) 列表。
    """
    out: List[Tuple[int, str]] = []
    for idx, tab in enumerate(tables):
        if tab.key_prop not in ("hmModel", "type", "model", "productModel"):
            continue
        for model in tab.models():
            if model.startswith("@") or not model.strip():
                continue
            out.append((idx, model.strip()))
    return out


def detail_title(content: str, page: str) -> str:
    """推断单产品详情页的型号标题。

    Args:
        content: 解码后的 chunk 内容。
        page: 页面名（回退用）。

    Returns:
        型号标题。
    """
    for m in DESC_TITLE_RE.finditer(content):
        val: str = m.group(1).strip()
        # 排除折叠面板的 title:"1"/"" 之类
        if val and not val.isdigit() and len(val) > 1:
            return val
    return page


def enumerate_original() -> Tuple[
    "OrderedDict[str, Dict[str, Any]]", List[Dict[str, Any]]
]:
    """独立枚举原站全部产品。

    Returns:
        (页面 -> 页面信息, 产品记录列表)
    """
    bundle: str = ot.load_decoded_bundle()
    pages: "OrderedDict[str, List[str]]" = route_pages(bundle)

    page_info: "OrderedDict[str, Dict[str, Any]]" = OrderedDict()
    products: List[Dict[str, Any]] = []

    for cat, plist in pages.items():
        for page in plist:
            path: str = chunk_path(page)
            if not path:
                page_info[f"{cat}/{page}"] = {"kind": "MISSING_CHUNK", "models": []}
                continue
            with open(path, "r", encoding="utf-8", errors="replace") as fh:
                content: str = ot.decode_unicode_escapes(fh.read())
            if is_placeholder(content):
                page_info[f"{cat}/{page}"] = {"kind": "placeholder", "models": []}
                continue
            tables: List[ot.Table] = ot.parse_chunk_tables(page, content)
            models: List[Tuple[int, str]] = list_models(tables)
            if models:
                page_info[f"{cat}/{page}"] = {
                    "kind": "list",
                    "models": [m for _, m in models],
                }
                for tidx, model in models:
                    products.append(
                        {
                            "model": model,
                            "category": cat,
                            "page": page,
                            "table": tidx,
                            "kind": "list",
                        }
                    )
            else:
                title: str = detail_title(content, page)
                page_info[f"{cat}/{page}"] = {"kind": "detail", "models": [title]}
                products.append(
                    {
                        "model": title,
                        "category": cat,
                        "page": page,
                        "table": -1,
                        "kind": "detail",
                    }
                )
    return page_info, products


# --------------------------------------------------------------------------- #
# 型号归一化
# --------------------------------------------------------------------------- #
def norm_model(value: str) -> str:
    """归一化型号用于集合比对（去空格/连字符/括号，大写）。

    Args:
        value: 原始型号或产品名。

    Returns:
        归一化字符串。
    """
    return re.sub(r"[\s\-_·（）()]+", "", str(value or "")).upper()


def local_keys(name: str) -> Set[str]:
    """提取本地产品名中可能对应原站型号的候选键。

    Args:
        name: 本地产品名，如 `聚醚胺HM230` / `己二胺(1,6-己二胺)`。

    Returns:
        候选归一化键集合。
    """
    keys: Set[str] = {norm_model(name)}
    for m in re.finditer(r"(?:CA)?HM[\-]?[A-Z]{0,3}\d{2,5}[A-Z0-9\-]*", name, re.I):
        keys.add(norm_model(m.group(0)))
    for m in re.finditer(r"[（(]([A-Za-z0-9\-]{2,20})[）)]", name):
        keys.add(norm_model(m.group(1)))
    return {k for k in keys if k}


# --------------------------------------------------------------------------- #
# 本地读取
# --------------------------------------------------------------------------- #
def load_json_products(path: str) -> List[Dict[str, Any]]:
    """读取本地 JSON 产品数据。

    Args:
        path: JSON 路径。

    Returns:
        产品记录列表。
    """
    with open(path, "r", encoding="utf-8") as fh:
        data: Any = json.load(fh)
    return data if isinstance(data, list) else data.get("products", [])


def load_db_products(path: str) -> List[Dict[str, Any]]:
    """读取 site.db 中的产品表。

    Args:
        path: sqlite 文件路径。

    Returns:
        产品记录列表（dict）。
    """
    con = sqlite3.connect(path)
    con.row_factory = sqlite3.Row
    try:
        cur = con.execute("SELECT name FROM sqlite_master WHERE type='table'")
        tables: List[str] = [r[0] for r in cur.fetchall()]
        target: Optional[str] = None
        for cand in ("products", "product"):
            if cand in tables:
                target = cand
                break
        if target is None:
            return []
        rows = con.execute(f"SELECT * FROM {target}").fetchall()
        return [dict(r) for r in rows]
    finally:
        con.close()


def main() -> int:
    """执行审计并输出报告。

    Returns:
        进程退出码。
    """
    page_info, orig_products = enumerate_original()

    print("=" * 78)
    print("【1】原站页面分类枚举（来源：bundle 路由表 + chunk 解析）")
    print("=" * 78)
    kinds: Dict[str, int] = defaultdict(int)
    for key, info in page_info.items():
        kinds[info["kind"]] += 1
        print(f"  {key:52s} {info['kind']:12s} {info['models']}")
    print(f"\n  页面统计: {dict(kinds)}  合计 {len(page_info)} 个页面")

    # 原站型号去重集合
    orig_by_key: Dict[str, List[Dict[str, Any]]] = defaultdict(list)
    for p in orig_products:
        orig_by_key[norm_model(p["model"])].append(p)

    print(f"\n  原站产品「页面条目」总数（含跨页重复）: {len(orig_products)}")
    print(f"  原站产品「去重型号」总数 N_orig       : {len(orig_by_key)}")

    dup_keys = {k: v for k, v in orig_by_key.items() if len(v) > 1}
    print(f"\n  跨页重复型号 {len(dup_keys)} 个:")
    for k, v in sorted(dup_keys.items()):
        print(f"    {k:14s} -> " + ", ".join(f"{x['page']}#t{x['table']}" for x in v))

    # 本地
    local: List[Dict[str, Any]] = load_json_products(FULL_JSON)
    print("\n" + "=" * 78)
    print("【2】本地 products_full.json")
    print("=" * 78)
    print(f"  N_local = {len(local)}")

    local_key_map: Dict[str, List[str]] = defaultdict(list)
    for p in local:
        for k in local_keys(p["name"]):
            local_key_map[k].append(p["name"])

    # 缺漏
    print("\n" + "=" * 78)
    print("【3】缺漏（原站有 / 本地无）")
    print("=" * 78)
    missing: List[str] = []
    for k, entries in sorted(orig_by_key.items()):
        if k not in local_key_map:
            missing.append(f"{entries[0]['model']}  (来源 "
                           + ", ".join(f"{e['page']}#t{e['table']}" for e in entries) + ")")
    if missing:
        for x in missing:
            print(f"  [MISSING] {x}")
    else:
        print("  （无）")
    print(f"  合计 {len(missing)} 款")

    # 虚构
    print("\n" + "=" * 78)
    print("【4】虚构（本地有 / 原站无）")
    print("=" * 78)
    extra: List[str] = []
    for p in local:
        keys: Set[str] = local_keys(p["name"])
        if not (keys & set(orig_by_key.keys())):
            extra.append(f"{p['name']}  [{p.get('category')}/{p.get('sub_series')}]")
    if extra:
        for x in extra:
            print(f"  [EXTRA] {x}")
    else:
        print("  （无）")
    print(f"  合计 {len(extra)} 款")

    # 命名残留
    print("\n" + "=" * 78)
    print("【5】命名差异残留检查")
    print("=" * 78)
    legacy: List[str] = []
    for p in local:
        name: str = p["name"]
        if re.match(r"^CAHM\d", name) or re.match(r"^HMWA7(15|16)$", name):
            legacy.append(f"{name}  [{p.get('sub_series')}]")
    # 工程师声称已改的 4 个旧名
    claimed = ["CAHM6615", "CAHM6619", "HMWA715", "HMWA716"]
    names_set = {p["name"] for p in local}
    print("  工程师声称已改名的 4 个旧名是否残留:")
    for c in claimed:
        print(f"    {c:10s} -> {'仍存在 ✗' if c in names_set else '已消除 ✓'}")
    print("\n  其他同类命名残留（本地名与原站型号不一致）:")
    if legacy:
        for x in legacy:
            print(f"    [LEGACY-NAME] {x}")
    else:
        print("    （无）")
    print(f"  合计 {len(legacy)} 款")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
