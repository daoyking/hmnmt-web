#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""第 2 轮返工的最终 ground-truth 快照：
按 qa_spec_audit.py 的口径（orig_row_specs）逐表逐行展开原站数据，
直接打印「审计期望值」，写脚本时照抄即可，杜绝二次臆测。
"""

from __future__ import annotations

import json
import os
import re
import sys
from collections import OrderedDict, defaultdict
from typing import Any, Dict, List, Tuple

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(SCRIPT_DIR)
sys.path.insert(0, SCRIPT_DIR)

import orig_tables as ot  # noqa: E402
import qa_spec_audit as qsa  # noqa: E402

bundle = ot.load_decoded_bundle()
zh, en = ot.build_i18n(bundle)

CHUNKS: List[Tuple[str, str]] = [
    ("polyetheramine", "聚醚胺固化剂"),
    ("cycloaliphaticAmine", "脂环胺固化剂"),
    ("phenalkamine", "酚醛胺固化剂"),
    ("solventborne", "丙烯酸树脂（溶剂型）"),
    ("waterborneEpoxyResin", "水性环氧树脂"),
    ("waterborneAlkydResin", "水性醇酸树脂"),
    ("lowhalogen", "低卤素活性稀释剂"),
    ("highPurity", "高纯度活性稀释剂"),
    ("monodiandmulti", "单双以及多官能团特种稀释剂"),
    ("aliphaticAmine", "(脂肪胺页-低卤素同表)"),
    ("hmEpoxyResin", "多功能环氧树脂"),
]

for chunk, series in CHUNKS:
    try:
        content = ot.load_chunk_content(chunk)
    except Exception as exc:  # noqa: BLE001
        print(f"### {chunk}: LOAD FAIL {exc}")
        continue
    tables = ot.parse_chunk_tables(chunk, content)
    print("=" * 78)
    print(f"### chunk={chunk}  series={series}  tables={len(tables)}")
    print("=" * 78)
    for ti, tb in enumerate(tables):
        print(f"-- TABLE#{ti} key={tb.key_prop} rows={len(tb.rows)}")
        print(f"   cols: {[(c.prop, c.label(zh), c.unit) for c in tb.columns]}")
        for m in tb.models():
            row = tb.row_of(m)
            specs, feat, app, chem = qsa.orig_row_specs(tb, row, zh)
            print(f"   [{m}] chem={chem!r}")
            print(f"        specs={specs}")
            print(f"        feat={feat!r}")
            print(f"        app={app!r}")

print()
print("=" * 78)
print("### benzylAlcohol 原始 chunk 文本（找规格表/描述项）")
print("=" * 78)
import glob  # noqa: E402

for path in sorted(glob.glob(os.path.join(ot.CHUNK_DIR, "*.js"))):
    base = os.path.basename(path)
    if not base.lower().startswith("benzylalcohol"):
        continue
    text = ot.decode_unicode_escapes(open(path, encoding="utf-8", errors="replace").read())
    print(f"--- {base} ---")
    print(text)

print()
print("=" * 78)
print("### 含 HM126-90 / HM901-60 的 chunk 与表（溶液型）")
print("=" * 78)
for path in sorted(glob.glob(os.path.join(ot.CHUNK_DIR, "*.js"))):
    base = os.path.basename(path)
    raw = open(path, encoding="utf-8", errors="replace").read()
    if "126-90" not in raw and "901-60" not in raw:
        continue
    text = ot.decode_unicode_escapes(raw)
    tables = ot.parse_chunk_tables(base, text)
    print(f"--- {base}: {len(tables)} table(s) ---")
    for ti, tb in enumerate(tables):
        print(f"  TABLE#{ti} key={tb.key_prop} cols={[(c.prop, c.label(zh), c.unit) for c in tb.columns]}")
        for m in tb.models():
            row = tb.row_of(m)
            specs, feat, app, chem = qsa.orig_row_specs(tb, row, zh)
            print(f"    [{m}] specs={specs} feat={feat!r} app={app!r} chem={chem!r}")

print()
print("=" * 78)
print("### 本地 sub_series 分布（当前 149 态）")
print("=" * 78)
full: List[Dict[str, Any]] = json.load(open(os.path.join(ROOT, "backend", "products_full.json"), encoding="utf-8"))
grp: Dict[str, List[str]] = defaultdict(list)
for p in full:
    grp[p.get("sub_series") or "(空)"].append(p["name"])
for k in sorted(grp):
    print(f"  {k}({len(grp[k])}): {grp[k]}")

print()
print("=" * 78)
print("### 本地 specs != specs_json 的 35 条清单")
print("=" * 78)
bad: List[str] = []
for p in full:
    sj = p.get("specs_json")
    if not sj:
        continue
    try:
        parsed = json.loads(sj)
    except (TypeError, ValueError):
        continue
    a = json.dumps(p.get("specs") or [], ensure_ascii=False, sort_keys=True)
    b = json.dumps(parsed, ensure_ascii=False, sort_keys=True)
    if a != b:
        bad.append(p["name"])
print(f"  共 {len(bad)} 条: {bad}")
