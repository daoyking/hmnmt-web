#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Recon 3: sub_series membership + dodecylphenol spec extraction."""
import json
import os
import re
import sys
import glob

PROJECT_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CHUNK_DIR = "/tmp/orig_all"

full = json.load(open(os.path.join(PROJECT_ROOT, "backend", "products_full.json"),
                      encoding="utf-8"))

subs = ["丙烯酸树脂（溶剂型）", "水性环氧树脂", "酚醛胺固化剂", "聚醚胺固化剂",
        "脂环胺固化剂", "低卤素活性稀释剂", "单双以及多官能团特种稀释剂",
        "高纯度活性稀释剂"]
print("===== sub_series membership =====")
for s in subs:
    members = [(p["name"], p.get("sort")) for p in full if p.get("sub_series") == s]
    print(f"\n{s}  ({len(members)}):")
    for n, so in sorted(members, key=lambda x: (x[1] is None, x[1])):
        print(f"    {n}  sort={so}")

print("\n===== dodecylphenol chunk raw spec scan =====")
for path in sorted(glob.glob(os.path.join(CHUNK_DIR, "dodecylphenol-*.js"))):
    raw = open(path, encoding="utf-8", errors="replace").read()
    # decode unicode escapes
    try:
        from orig_tables import decode_unicode_escapes
        content = decode_unicode_escapes(raw)
    except Exception:
        content = raw
    # find occurrences of spec-related chinese terms with surrounding context
    for kw in ["分子量", "外观", "密度", "水分", "含量", "熔点", "羟值", "DODECYLPHENOL", "dodecyl"]:
        for m in re.finditer(re.escape(kw), content):
            start = max(0, m.start() - 60)
            end = min(len(content), m.end() + 80)
            snippet = content[start:end].replace("\n", " ")
            print(f"  [{kw}] ...{snippet}...")
            break  # one context per keyword
