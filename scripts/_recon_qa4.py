#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""第 2 轮返工前的最后一批侦察：
1. dodecylphenol（十二烷基酚）原站 6 项规格的确切取值（数据在 i18n 里，不是表）
2. monodiandmulti（单双及多官能团特种稀释剂）原站表型号清单 + HM501 行
3. 本地一条完整记录的字段结构（用于新建记录时 1:1 对齐 schema）
4. 苯甲醇 / 十二烷基酚 本地当前记录
"""

from __future__ import annotations

import json
import os
import re
import sqlite3
import sys
from typing import Dict, List

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import orig_tables as ot  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BACKEND = os.path.join(ROOT, "backend")

bundle = ot.load_decoded_bundle()
zh, en = ot.build_i18n(bundle)

print("=" * 78)
print("【1】i18n 中含 dodecylphenol / Dodecyl 的命名空间与键")
print("=" * 78)
for ns, kv in zh.items():
    if "dodecyl" in ns.lower():
        print(f"--- ns={ns} ({len(kv)} keys) ---")
        for k, v in kv.items():
            print(f"    {k:48s} = {v!r}   | en={en.get(ns, {}).get(k, '')!r}")

print()
print("=" * 78)
print("【2】全量 i18n 中值/键包含 '十二烷基酚' 或 'Dodecylphenol' 的条目")
print("=" * 78)
hits = 0
for ns, kv in zh.items():
    for k, v in kv.items():
        if "十二烷基酚" in v or "dodecylphenol" in k.lower() or "Dodecylphenol" in v:
            print(f"    {ns}.{k} = {v!r}")
            hits += 1
            if hits > 120:
                break
    if hits > 120:
        break

print()
print("=" * 78)
print("【3】chunk 文件中含 dodecylphenol 的文件 + 其中的表 / 规格文本")
print("=" * 78)
import glob  # noqa: E402

for path in sorted(glob.glob(os.path.join(ot.CHUNK_DIR, "*.js"))):
    base = os.path.basename(path)
    with open(path, "r", encoding="utf-8", errors="replace") as fh:
        raw = fh.read()
    if "odecylphenol" not in raw and "odecyl" not in raw:
        continue
    text = ot.decode_unicode_escapes(raw)
    print(f"--- chunk {base} (len={len(text)}) ---")
    # 提取所有 i18n 引用
    refs = sorted(set(re.findall(r'\w+\(\s*"([A-Za-z0-9_]+\.[A-Za-z0-9_]+)"\s*\)', text)))
    print(f"    i18n refs ({len(refs)}):")
    for r in refs:
        print(f"      {r:60s} -> zh={ot.t(zh, r)!r}")
    tables = ot.parse_chunk_tables(base, text) if hasattr(ot, "parse_chunk_tables") else []
    print(f"    tables parsed: {len(tables)}")
    for ti, tb in enumerate(tables):
        print(f"      TABLE#{ti} cols={[c.prop for c in tb.columns]} models={tb.models()}")

print()
print("=" * 78)
print("【4】monodiandmulti 原站表（型号清单 + 全部行）")
print("=" * 78)


def dump_chunk(keyword: str) -> None:
    for path in sorted(glob.glob(os.path.join(ot.CHUNK_DIR, "*.js"))):
        base = os.path.basename(path)
        if keyword.lower() not in base.lower():
            continue
        with open(path, "r", encoding="utf-8", errors="replace") as fh:
            text = ot.decode_unicode_escapes(fh.read())
        tables = ot.parse_chunk_tables(base, text)
        print(f"--- chunk {base}: {len(tables)} table(s) ---")
        for ti, tb in enumerate(tables):
            print(f"  TABLE#{ti} key_prop={tb.key_prop}")
            print(f"    cols: {[(c.prop, c.label(zh), c.unit) for c in tb.columns]}")
            for row in tb.rows:
                vals = {c.prop: tb.resolve(row.get(c.prop, ''), zh) for c in tb.columns}
                print(f"    ROW {vals}")


dump_chunk("monodiandmulti")

print()
print("=" * 78)
print("【5】本地一条完整记录的字段结构（products_full.json 首条）")
print("=" * 78)
with open(os.path.join(BACKEND, "products_full.json"), "r", encoding="utf-8") as fh:
    full: List[Dict] = json.load(fh)
print(f"记录数={len(full)}")
print(json.dumps(full[0], ensure_ascii=False, indent=2)[:2500])

print()
print("=" * 78)
print("【6】本地：苯甲醇 / 十二烷基酚 / HM901 / HM8150* / HMWT56 / HM819 / HM650x 当前记录")
print("=" * 78)
targets = ["苯甲醇", "十二烷基酚", "HM901", "HM8150", "HM8170E", "HMWT56", "HM819",
           "HM6502", "HM6504", "HM6508", "HM190", "HMWA74E", "HM621", "HM501"]
for p in full:
    nm = p.get("name", "")
    if any(t in nm for t in targets):
        print(f"--- name={nm!r} id={p.get('id')} series={p.get('series')!r} sub={p.get('sub_series')!r}")
        print(f"    features={p.get('features')!r}")
        print(f"    application={p.get('application')!r}")
        for s in p.get("specs", []) or []:
            print(f"      spec: {s}")

print()
print("=" * 78)
print("【7】site.db products 表结构")
print("=" * 78)
conn = sqlite3.connect(os.path.join(BACKEND, "site.db"))
cur = conn.cursor()
cur.execute("PRAGMA table_info(products)")
for r in cur.fetchall():
    print("   ", r)
cur.execute("SELECT COUNT(*) FROM products")
print("  count =", cur.fetchone()[0])
cur.execute("SELECT * FROM products LIMIT 1")
cols = [d[0] for d in cur.description]
row = cur.fetchone()
print("  sample row:")
for c, v in zip(cols, row):
    sv = str(v)
    print(f"    {c:20s} = {sv[:200]!r}")
conn.close()
