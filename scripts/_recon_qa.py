#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Reconnaissance: dump exact original-site rows for all QA-rework targets."""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import orig_tables as ot

TARGET_RAW = {
    "HM126-90", "HM901-60", "HM901",
    "HM8150", "HM8150S", "HM8170E",
    "HMWT56", "HM819", "HMWT64", "HMWT100",
    "HM6501", "HM6502", "HM6503", "HM6504", "HM6505", "HM6506", "HM6507", "HM6508",
    "HM621", "HM501", "HM6701",
    "HM6610", "HM6611", "HM6613", "HM6614", "HM6615", "HM6616", "HM6617",
    "HM6618", "HM6619", "HM6620",
    "BENZYLALCOHOL", "DODECYLPHENOL", "benzylAlcohol", "dodecylphenol",
    "BENZYLDIMETHYLAMINE", "HEXAMETHYLENEDIAMINE", "PENTAMETHYLENEDIAMINE",
    "IPDA", "MXDA", "HMDA",
    "HM230", "HM400", "HM403", "HM600", "HM2000", "HM5000",
}


def main():
    bundle = ot.load_decoded_bundle()
    zh, en = ot.build_i18n(bundle)
    all_tables = ot.load_all_tables()
    print(f"total chunks with tables: {len(all_tables)}")

    for base, tables in all_tables.items():
        for ti, tab in enumerate(tables):
            models = tab.models()
            hit = [m for m in models if m.upper() in {t.upper() for t in TARGET_RAW}]
            if not hit:
                continue

            print("\n" + "=" * 72)
            print(f"CHUNK={base}  TABLE#{ti}  key_prop={tab.key_prop}")
            print("COLUMNS (prop | label_zh | label_en | unit):")
            for c in tab.columns:
                print(f"   {c.prop:18} | {c.label(zh):12} | {c.label(en):20} | {c.unit!r}")
            print("ROWS:")
            for m in hit:
                row = tab.row_of(m)
                if row is None:
                    continue
                resolved = {k: tab.resolve(v, zh) for k, v in row.items()}
                print(f"  >>> {m}")
                print("      " + json.dumps(resolved, ensure_ascii=False))


if __name__ == "__main__":
    main()
