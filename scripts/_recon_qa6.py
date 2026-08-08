#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""最后一批核对：generalPurposeEpoxyResin 的 HM901 真值、
苯甲醇/十二烷基酚 的 cas/molecular_formula 字段、
脂环胺 6614/6618/6620 现状、site.db id 与 JSON 顺序是否一致。
"""

from __future__ import annotations

import glob
import json
import os
import sqlite3
import sys
from typing import Any, Dict, List

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(SCRIPT_DIR)
sys.path.insert(0, SCRIPT_DIR)

import orig_tables as ot  # noqa: E402
import qa_spec_audit as qsa  # noqa: E402

bundle = ot.load_decoded_bundle()
zh, en = ot.build_i18n(bundle)

print("=" * 78)
print("【A】generalPurposeEpoxyResin chunk 的全部表（找 HM901 真值）")
print("=" * 78)
for path in sorted(glob.glob(os.path.join(ot.CHUNK_DIR, "*.js"))):
    base = os.path.basename(path)
    if not base.lower().startswith("generalpurposeepoxyresin"):
        continue
    text = ot.decode_unicode_escapes(open(path, encoding="utf-8", errors="replace").read())
    tables = ot.parse_chunk_tables(base, text)
    print(f"--- {base}: {len(tables)} table(s), len={len(text)}")
    for ti, tb in enumerate(tables):
        print(f"  TABLE#{ti} key={tb.key_prop} cols={[(c.prop, c.label(zh), c.unit) for c in tb.columns]}")
        for m in tb.models():
            specs, feat, app, chem = qsa.orig_row_specs(tb, tb.row_of(m), zh)
            print(f"    [{m}] specs={specs} feat={feat!r} app={app!r}")

print()
print("=" * 78)
print("【B】任何 chunk 中出现 HM901 / HM190 的表行")
print("=" * 78)
for path in sorted(glob.glob(os.path.join(ot.CHUNK_DIR, "*.js"))):
    base = os.path.basename(path)
    raw = open(path, encoding="utf-8", errors="replace").read()
    if "HM901" not in raw and "HM190" not in raw:
        continue
    text = ot.decode_unicode_escapes(raw)
    tables = ot.parse_chunk_tables(base, text)
    for ti, tb in enumerate(tables):
        for m in tb.models():
            if "901" in m or "190" in m:
                specs, feat, app, chem = qsa.orig_row_specs(tb, tb.row_of(m), zh)
                print(f"  {base}#t{ti} [{m}] specs={specs} feat={feat!r} app={app!r}")
    # 描述型（HmDescriptions）里出现的 901
    import re as _re
    for mm in _re.finditer(r"HM901[-\w]*", text):
        seg = text[max(0, mm.start() - 220): mm.start() + 220]
        print(f"  ~ {base} 上下文: ...{seg}...")
        break

print()
print("=" * 78)
print("【C】苯甲醇 / 十二烷基酚 相关 i18n 取值")
print("=" * 78)
REFS = [
    "generalPurposeEpoxyResin.CASNo", "generalPurposeEpoxyResin.MolecularFormula",
    "catalystsAndAdditives.MolecularWeight", "catalystsAndAdditives.BoilingPoint",
    "epoxyDiluents.FreezingPoint", "epoxyDiluents.FlashPoint",
    "catalystsAndAdditives.Density", "epoxyDiluents.BenzylAlcoholDensity",
    "catalystsAndAdditives.Purity", "catalystsAndAdditives.Solubility",
    "epoxyDiluents.BenzylAlcoholSolubility",
    "epoxyDiluents.KeyCharacteristics", "epoxyDiluents.KeyCharacteristicsContent",
    "epoxyDiluents.UniqueLatentSolventEffect",
    "epoxyDiluents.UniqueLatentSolventEffectContent",
    "generalPurposeEpoxyResin.Appearance",
    "catalystsAndAdditives.Colorlesstopaleyellowtransparentliquid",
    "catalystsAndAdditives.DodecylphenolBoilingPoint",
    "catalystsAndAdditives.MoistureContent",
]
for r in REFS:
    print(f"  {r:62s} zh={ot.t(zh, r)!r}")
    print(f"  {'':62s} en={ot.t(en, r)!r}")

print()
print("=" * 78)
print("【D】本地 苯甲醇 / 十二烷基酚 / 脂环胺 6614,6618,6620 完整记录")
print("=" * 78)
full: List[Dict[str, Any]] = json.load(
    open(os.path.join(ROOT, "backend", "products_full.json"), encoding="utf-8"))
WANT = {"苯甲醇", "十二烷基酚", "HM6614", "HM6618", "HM6620", "HM6610", "HM6701",
        "CAHM6611", "HM6611", "HM6615", "HM901"}
for p in full:
    if p.get("name") in WANT:
        d = {k: v for k, v in p.items() if k not in ("specs_json", "tags_json")}
        print(json.dumps(d, ensure_ascii=False)[:1600])
        print()

print("=" * 78)
print("【E】site.db id 顺序 vs products_full.json 顺序")
print("=" * 78)
con = sqlite3.connect(os.path.join(ROOT, "backend", "site.db"))
rows = con.execute("SELECT id, name, sub_series FROM products ORDER BY id").fetchall()
con.close()
print(f"  db rows={len(rows)}  full={len(full)}")
mismatch = 0
for i, (rid, nm, ss) in enumerate(rows):
    fj = full[i] if i < len(full) else {}
    if fj.get("name") != nm:
        mismatch += 1
        if mismatch <= 12:
            print(f"  #{i} id={rid} db={nm!r}/{ss!r}  json={fj.get('name')!r}/{fj.get('sub_series')!r}")
print(f"  顺序不一致处 = {mismatch}")
print(f"  id 连续 1..N ? {[r[0] for r in rows] == list(range(1, len(rows) + 1))}")

print()
print("=" * 78)
print("【F】seed 与 full 是否同序同内容")
print("=" * 78)
seed: List[Dict[str, Any]] = json.load(
    open(os.path.join(ROOT, "backend", "products_seed.json"), encoding="utf-8"))
print(f"  seed={len(seed)} full={len(full)}")
print(f"  同序? {[p['name'] for p in seed] == [p['name'] for p in full]}")
fk = set().union(*[set(p.keys()) for p in full])
sk = set().union(*[set(p.keys()) for p in seed])
print(f"  full 字段集: {sorted(fk)}")
print(f"  seed 字段集: {sorted(sk)}")
