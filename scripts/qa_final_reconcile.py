#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
QA 最终对账：在 qa_independent_audit 的原始枚举结果上，
应用「中文名 / CA 前缀 / 别名」等价映射，得出真实缺漏与虚构清单。

独立于工程师脚本，只复用 orig_tables.py 的解析原语。
"""
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from qa_independent_audit import enumerate_original, norm_model, local_keys  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FULL = os.path.join(ROOT, "backend", "products_full.json")

# 等价映射：本地名（或其规范化形式） -> 原站型号（规范化形式）
# 依据：逐页核对原站 detail 页 i18n key 与本地中文名的对应关系
ALIAS = {
    # 中文名 <-> 原站英文/拼音 key
    "苯甲醇": "BENZYLALCOHOL",
    "苄基二甲胺": "BENZYLDIMETHYLAMINE",
    "十二烷基酚": "DODECYLPHENOL",
    "己二胺(1,6-己二胺)": "HEXAMETHYLENEDIAMINE",
    "戊二胺(1,5-戊二胺)": "PENTAMETHYLENEDIAMINE",
    "异佛尔酮二胺(IPDA)": "IPDA",
    "间苯二甲胺(MXDA)": "MXDA",
    "4,4'-二氨基二环己基甲烷(HMDA)": "HMDA",
    "聚醚胺HM230": "HM230",
    "聚醚胺HM400": "HM400",
    "聚醚胺HM403": "HM403",
    "聚醚胺HM600": "HM600",
    "聚醚胺HM2000": "HM2000",
    "聚醚胺HM5000": "HM5000",
    # 原站带括号后缀
    "HM126": "HM126(E44)",
}


def norm_alias(name: str) -> str:
    n = (name or "").strip()
    if n in ALIAS:
        return norm_model(ALIAS[n])
    return norm_model(n)


def ca_equiv(k: str) -> str:
    """CAHMxxxx 是本地为区分脂环胺系列自造的前缀，原站型号为 HMxxxx。"""
    if k.startswith("CAHM"):
        return "HM" + k[4:]
    return k


def main():
    _pages, orig = enumerate_original()
    orig_keys = set()
    orig_name_by_key = {}
    for p in orig:
        k = norm_model(p["model"])
        orig_keys.add(k)
        orig_name_by_key.setdefault(k, p["model"])

    with open(FULL, encoding="utf-8") as f:
        local = json.load(f)

    local_map = {}
    for p in local:
        k = norm_alias(p.get("name", ""))
        local_map.setdefault(k, []).append(p.get("name"))

    # 1) 缺漏：原站有、本地无（本地键先做 CA 等价折叠）
    local_expanded = set()
    for k in local_map:
        local_expanded.add(k)
        local_expanded.add(ca_equiv(k))

    missing = sorted(k for k in orig_keys if k not in local_expanded)

    # 2) 虚构：本地有、原站无
    fabricated = []
    for k, names in sorted(local_map.items()):
        if k in orig_keys:
            continue
        if ca_equiv(k) in orig_keys:
            continue  # CA 前缀等价命中
        fabricated.append((k, names))

    # 3) 命名残留
    legacy = sorted(n for p in local for n in [p.get("name", "")]
                    if re.match(r"^(CAHM|HMWA7(15|16))", n or ""))

    print("=" * 70)
    print("QA 最终对账（已应用等价映射）")
    print("=" * 70)
    print(f"原站去重型号数 N_orig = {len(orig_keys)}")
    print(f"本地产品数     N_local = {len(local)}")
    print()
    print(f"[缺漏] 原站有、本地无 —— {len(missing)} 款")
    for k in missing:
        print(f"   - {orig_name_by_key[k]}")
    print()
    print(f"[虚构] 本地有、原站无 —— {len(fabricated)} 款")
    for k, names in fabricated:
        print(f"   - {'/'.join(names)}")
    print()
    print(f"[命名残留] CAHM* / HMWA715 / HMWA716 —— {len(legacy)} 款")
    for n in legacy:
        print(f"   - {n}")
    print()


if __name__ == "__main__":
    main()
