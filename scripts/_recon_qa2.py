#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Recon 2: HM901 solid table, waterborneAlkyd model list, benzylAlcohol/dodecylphenol
tables, and current local state of all P0/P1 targets."""
import json
import os
import re
import sys
import glob

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import orig_tables as ot

CHUNK_DIR = "/tmp/orig_all"
PROJECT_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def dump_table(base, ti, tab, zh):
    print(f"\nCHUNK={base} TABLE#{ti} key={tab.key_prop}")
    print("  COLS:", ", ".join(
        f"{c.prop}({c.label(zh)})" for c in tab.columns))
    for m in tab.models():
        row = tab.row_of(m)
        if row is None:
            continue
        resolved = {k: tab.resolve(v, zh) for k, v in row.items()}
        print(f"    >>> {m}: {json.dumps(resolved, ensure_ascii=False)}")


def main():
    bundle = ot.load_decoded_bundle()
    zh, _ = ot.build_i18n(bundle)
    all_tables = ot.load_all_tables()

    # 1) hmEpoxyResin TABLE#0 (solid) and waterborneAlkydResin
    for base in ("hmEpoxyResin", "waterborneAlkydResin", "waterborneAlkyd"):
        if base in all_tables:
            for ti, tab in enumerate(all_tables[base]):
                print(f"\n##### {base} TABLE#{ti} models={tab.models()}")
                if base == "hmEpoxyResin" and ti == 0:
                    dump_table(base, ti, tab, zh)
                if base.startswith("waterborneAlkyd"):
                    dump_table(base, ti, tab, zh)

    # 2) find benzylAlcohol / dodecylphenol chunks
    terms = ["苯甲醇", "BENZYLALCOHOL", "benzylAlcohol",
             "十二烷基酚", "DODECYLPHENOL", "dodecylphenol", "十二烷基"]
    print("\n===== search chunks for benzyl/dodecyl terms =====")
    for path in sorted(glob.glob(os.path.join(CHUNK_DIR, "*.js"))):
        try:
            raw = open(path, encoding="utf-8", errors="replace").read()
        except Exception:
            continue
        if not any(t in raw for t in terms):
            continue
        base = os.path.basename(path).split("-")[0]
        print(f"\n>>> hit in chunk base={base}  file={os.path.basename(path)}")
        try:
            content = ot.decode_unicode_escapes(raw)
            tables = ot.parse_chunk_tables(base, content)
            for ti, tab in enumerate(tables):
                dump_table(base, ti, tab, zh)
        except Exception as e:
            print(f"    parse error: {e}")

    # 3) current local state of P0/P1 targets
    full = json.load(open(os.path.join(PROJECT_ROOT, "backend", "products_full.json"),
                          encoding="utf-8"))
    targets = ["HM126-90", "HM901-60", "HM190", "HMWA74E", "HM6614", "HM6615",
               "HM6618", "HM6619", "HM6620", "HM6611", "HM6613", "HM6616", "HM6617",
               "HM6701", "HM621", "HM501", "HM8150", "HM8150S", "HM8170E", "HMWT56",
               "HM819", "HM6502", "HM6504", "HM6508", "HM901", "十二烷基酚", "苯甲醇",
               "HMWA715", "HMWA716", "CAHM6615", "CAHM6619"]
    print("\n===== current local records (targets) =====")
    for p in full:
        if p["name"] in targets:
            specs = p.get("specs") or []
            print(f"\n  {p['name']}  cat={p.get('category')}  sub={p.get('sub_series')}  "
                  f"sort={p.get('sort')}")
            print(f"    features={p.get('features')!r}")
            print(f"    application={p.get('application')!r}")
            print(f"    specs({len(specs)}): " + json.dumps(
                [(s.get('label'), s.get('value')) for s in specs], ensure_ascii=False))


if __name__ == "__main__":
    main()
