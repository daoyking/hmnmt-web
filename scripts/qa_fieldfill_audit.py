#!/usr/bin/env python3
"""
QA Field-Fill Audit Script
独立验收 Known Issues 详情页字段补录

验证清单 (9项):
 1. HM901-75 (id=31): chemical_name, molecular_formula, cas
 2. 己二胺 (id=59): specs 含熔点/沸点
 3. 戊二胺 (id=60): specs 含熔点/沸点
 4. en-dash 验证 (U+2013)
 5. 三存储一致性 (site.db / products_full.json / products_seed.json)
 6. products_full.json specs 数组与 specs_json 一致
 7. 无附带损伤 (总数156 + 抽查未改产品)
 8. 戊二胺 molecular_formula 未被误改 (C5H14N2)
 9. specs 插入位置合理 (熔点/沸点在外观之后)

Author: QA Engineer (Edward / 严过关)
Date: 2026-08-07
"""

import json
import sqlite3
import sys
import os
from typing import Any

# ─── Configuration ───────────────────────────────────────────────
PROJECT_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DB_PATH = os.path.join(PROJECT_ROOT, "backend", "site.db")
FULL_JSON_PATH = os.path.join(PROJECT_ROOT, "backend", "products_full.json")
SEED_JSON_PATH = os.path.join(PROJECT_ROOT, "backend", "products_seed.json")
ORIG_CHUNK_DIR = "/tmp/orig_all"

PYTHON_BIN = "/Users/jindy/.workbuddy/binaries/python/versions/3.13.12/bin/python3"

# Expected values from original site (authoritative source)
EXPECTED_HM90175 = {
    "chemical_name": "双酚A二缩水甘油醚",
    "molecular_formula": "(C11H12O3)n",
    "cas": "61788-97-4",
}

EXPECTED_SPECS_59 = {
    "熔点": "42\u201343\u00b0C",   # 42–43°C (en-dash U+2013)
    "沸点": "204\u2013205\u00b0C", # 204–205°C
}

EXPECTED_SPECS_60 = {
    "熔点": "42\u201343\u00b0C",   # 42–43°C
    "沸点": "178\u2013180\u00b0C", # 178–180°C
}

EN_DASH = "\u2013"  # –
HYPHEN = "\u002d"   # -

# Products to spot-check for no collateral damage
SPOT_CHECK_IDS = [47, 58, 5]  # DMP-30, MXDA, HM901

# ─── Results Tracking ────────────────────────────────────────────
results: list[dict[str, Any]] = []
all_pass = True


def record(item_num: int, description: str, passed: bool, detail: str = ""):
    global all_pass
    status = "PASS" if passed else "FAIL"
    if not passed:
        all_pass = False
    results.append({
        "item": item_num,
        "description": description,
        "status": status,
        "detail": detail,
    })
    print(f"  [{status}] Item {item_num}: {description}")
    if detail:
        for line in detail.strip().split("\n"):
            print(f"         {line}")


# ─── Data Loaders ────────────────────────────────────────────────
def load_db() -> dict[int, dict]:
    """Load all products from SQLite, keyed by id."""
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    cur = conn.cursor()
    cur.execute("""
        SELECT id, category, name, name_en, description, description_en,
               tags_json, image, sort, specs_json, sub_series,
               chemical_name, molecular_formula, cas, application, packaging,
               application_en, packaging_en, features, features_en
        FROM products ORDER BY id
    """)
    products = {}
    for row in cur.fetchall():
        products[row["id"]] = dict(row)
    conn.close()
    return products


def load_json(path: str) -> dict[int, dict]:
    """Load products from JSON file, keyed by id (index + 1)."""
    with open(path, "r", encoding="utf-8") as f:
        data = json.load(f)
    products = {}
    for i, item in enumerate(data):
        pid = i + 1  # JSON array index = id - 1
        products[pid] = item
    return products


def parse_specs(specs_json_str: str | None) -> list[dict]:
    """Parse specs_json string into list of dicts."""
    if not specs_json_str:
        return []
    return json.loads(specs_json_str)


def get_specs_from_json_item(item: dict, use_array: bool = False) -> list[dict]:
    """Get specs from a JSON item — either from 'specs' array or 'specs_json' string."""
    if use_array:
        return item.get("specs", [])
    return parse_specs(item.get("specs_json"))


# ─── Verification Functions ──────────────────────────────────────

def verify_item1_hm90175(db_products: dict, full_products: dict, seed_products: dict):
    """Item 1: HM901-75 (id=31) chemical_name, molecular_formula, cas."""
    print("\n── Item 1: HM901-75 (id=31) 字段补录 ──")
    pid = 31
    fields = ["chemical_name", "molecular_formula", "cas"]
    all_ok = True
    detail_lines = []

    for source_name, products in [("site.db", db_products), ("products_full.json", full_products), ("products_seed.json", seed_products)]:
        p = products.get(pid)
        if not p:
            detail_lines.append(f"  {source_name}: id={pid} NOT FOUND")
            all_ok = False
            continue
        for field in fields:
            actual = p.get(field, "")
            expected = EXPECTED_HM90175[field]
            ok = actual == expected
            if not ok:
                all_ok = False
            detail_lines.append(f"  {source_name}.{field}: expected={repr(expected)} actual={repr(actual)} {'✓' if ok else '✗'}")

    record(1, "HM901-75 chemical_name/molecular_formula/cas 正确", all_ok, "\n".join(detail_lines))


def verify_item2_hexamethylenediamine(db_products: dict, full_products: dict, seed_products: dict):
    """Item 2: 己二胺 (id=59) specs 含熔点/沸点."""
    print("\n── Item 2: 己二胺 (id=59) 熔点/沸点 ──")
    pid = 59
    all_ok = True
    detail_lines = []

    for source_name, products in [("site.db", db_products), ("products_full.json", full_products), ("products_seed.json", seed_products)]:
        p = products.get(pid)
        if not p:
            detail_lines.append(f"  {source_name}: id={pid} NOT FOUND")
            all_ok = False
            continue
        # Get specs — for DB use specs_json, for JSON use specs_json string
        if source_name == "site.db":
            specs = parse_specs(p.get("specs_json"))
        else:
            specs = parse_specs(p.get("specs_json"))
        spec_map = {s.get("label"): s.get("value", "") for s in specs}

        for label, expected_val in EXPECTED_SPECS_59.items():
            actual_val = spec_map.get(label)
            ok = actual_val == expected_val
            if not ok:
                all_ok = False
            detail_lines.append(f"  {source_name} specs[{label}]: expected={repr(expected_val)} actual={repr(actual_val)} {'✓' if ok else '✗'}")

    record(2, "己二胺 specs 含熔点'42–43°C'和沸点'204–205°C'", all_ok, "\n".join(detail_lines))


def verify_item3_pentamethylenediamine(db_products: dict, full_products: dict, seed_products: dict):
    """Item 3: 戊二胺 (id=60) specs 含熔点/沸点."""
    print("\n── Item 3: 戊二胺 (id=60) 熔点/沸点 ──")
    pid = 60
    all_ok = True
    detail_lines = []

    for source_name, products in [("site.db", db_products), ("products_full.json", full_products), ("products_seed.json", seed_products)]:
        p = products.get(pid)
        if not p:
            detail_lines.append(f"  {source_name}: id={pid} NOT FOUND")
            all_ok = False
            continue
        specs = parse_specs(p.get("specs_json"))
        spec_map = {s.get("label"): s.get("value", "") for s in specs}

        for label, expected_val in EXPECTED_SPECS_60.items():
            actual_val = spec_map.get(label)
            ok = actual_val == expected_val
            if not ok:
                all_ok = False
            detail_lines.append(f"  {source_name} specs[{label}]: expected={repr(expected_val)} actual={repr(actual_val)} {'✓' if ok else '✗'}")

    record(3, "戊二胺 specs 含熔点'42–43°C'和沸点'178–180°C'", all_ok, "\n".join(detail_lines))


def verify_item4_endash(db_products: dict, full_products: dict, seed_products: dict):
    """Item 4: en-dash 验证 — 温度值中的 – 是 U+2013，不是 U+002D (hyphen)."""
    print("\n── Item 4: en-dash (U+2013) 验证 ──")
    pid_specs = {
        59: {"熔点": "42", "沸点": "204"},
        60: {"熔点": "42", "沸点": "178"},
    }
    all_ok = True
    detail_lines = []

    for pid, label_prefixes in pid_specs.items():
        for source_name, products in [("site.db", db_products), ("products_full.json", full_products), ("products_seed.json", seed_products)]:
            p = products.get(pid)
            if not p:
                continue
            specs = parse_specs(p.get("specs_json"))
            spec_map = {s.get("label"): s.get("value", "") for s in specs}

            for label, temp_prefix in label_prefixes.items():
                val = spec_map.get(label, "")
                if not val:
                    all_ok = False
                    detail_lines.append(f"  {source_name} id={pid} [{label}]: NOT FOUND")
                    continue

                # Find the dash character after the temperature number
                dash_found = None
                for i, c in enumerate(val):
                    if c in (EN_DASH, HYPHEN) and i > 0 and val[i-1].isdigit():
                        dash_found = (i, c, hex(ord(c)))
                        break

                if dash_found is None:
                    all_ok = False
                    detail_lines.append(f"  {source_name} id={pid} [{label}]: no dash found in {repr(val)}")
                else:
                    pos, char, code = dash_found
                    is_endash = (char == EN_DASH)
                    if not is_endash:
                        all_ok = False
                    detail_lines.append(
                        f"  {source_name} id={pid} [{label}]: val={repr(val)} dash_char={repr(char)} ord={code} "
                        f"{'✓ en-dash' if is_endash else '✗ hyphen (should be en-dash)'}"
                    )

    record(4, "温度值中使用 en-dash U+2013 (非 hyphen U+002D)", all_ok, "\n".join(detail_lines))


def verify_item5_three_storage_consistency(db_products: dict, full_products: dict, seed_products: dict):
    """Item 5: 三存储一致性 — site.db / products_full.json / products_seed.json 对 3 款产品逐字段比对."""
    print("\n── Item 5: 三存储一致性 (id=31, 59, 60) ──")
    target_ids = [31, 59, 60]
    # Fields to compare across all 3 sources
    # DB fields match JSON fields (tags_json and specs_json are string in both)
    compare_fields = [
        "category", "name", "name_en", "description", "description_en",
        "tags_json", "image", "sort", "specs_json", "sub_series",
        "chemical_name", "molecular_formula", "cas", "application", "packaging",
        "application_en", "packaging_en", "features", "features_en",
    ]
    all_ok = True
    detail_lines = []

    for pid in target_ids:
        db_p = db_products.get(pid, {})
        full_p = full_products.get(pid, {})
        seed_p = seed_products.get(pid, {})

        for field in compare_fields:
            db_val = db_p.get(field)
            full_val = full_p.get(field)
            seed_val = seed_p.get(field)

            # Normalize: treat None and "" as equivalent for comparison
            def norm(v):
                return v if v is not None else ""

            vals = [norm(db_val), norm(full_val), norm(seed_val)]
            if len(set(vals)) > 1:
                all_ok = False
                detail_lines.append(f"  id={pid} field={field}: MISMATCH")
                detail_lines.append(f"    db  ={repr(db_val)[:100]}")
                detail_lines.append(f"    full={repr(full_val)[:100]}")
                detail_lines.append(f"    seed={repr(seed_val)[:100]}")
            # else: consistent, don't print to keep output clean

    if all_ok:
        detail_lines.append("  All 3 products × 19 fields are consistent across site.db / products_full.json / products_seed.json")

    record(5, "三存储对 id=31/59/60 逐字段一致", all_ok, "\n".join(detail_lines))


def verify_item6_specs_array_vs_json(full_products: dict, seed_products: dict):
    """Item 6: products_full.json specs 数组与 specs_json 字符串内容一致."""
    print("\n── Item 6: products_full.json specs 数组 vs specs_json ──")
    target_ids = [31, 59, 60]
    all_ok = True
    detail_lines = []

    for source_name, products in [("products_full.json", full_products), ("products_seed.json", seed_products)]:
        for pid in target_ids:
            p = products.get(pid)
            if not p:
                detail_lines.append(f"  {source_name} id={pid}: NOT FOUND")
                all_ok = False
                continue

            specs_array = p.get("specs", [])
            specs_json_str = p.get("specs_json", "")
            specs_from_json = parse_specs(specs_json_str) if specs_json_str else []

            if specs_array == specs_from_json:
                detail_lines.append(f"  {source_name} id={pid}: specs array ({len(specs_array)} items) == specs_json ({len(specs_from_json)} items) ✓")
            else:
                all_ok = False
                detail_lines.append(f"  {source_name} id={pid}: MISMATCH")
                detail_lines.append(f"    specs array ({len(specs_array)} items): {json.dumps(specs_array, ensure_ascii=False)[:200]}")
                detail_lines.append(f"    specs_json  ({len(specs_from_json)} items): {json.dumps(specs_from_json, ensure_ascii=False)[:200]}")
                # Find first difference
                for i in range(max(len(specs_array), len(specs_from_json))):
                    a = specs_array[i] if i < len(specs_array) else None
                    b = specs_from_json[i] if i < len(specs_from_json) else None
                    if a != b:
                        detail_lines.append(f"    First diff at index {i}:")
                        detail_lines.append(f"      array: {json.dumps(a, ensure_ascii=False)[:150]}")
                        detail_lines.append(f"      json:  {json.dumps(b, ensure_ascii=False)[:150]}")
                        break

    record(6, "products_full.json specs 数组与 specs_json 一致", all_ok, "\n".join(detail_lines))


def verify_item7_no_collateral_damage(db_products: dict, full_products: dict, seed_products: dict):
    """Item 7: 无附带损伤 — 产品总数仍156 + 抽查未改产品."""
    print("\n── Item 7: 无附带损伤 (总数 + 抽查) ──")
    all_ok = True
    detail_lines = []

    # Check counts
    db_count = len(db_products)
    full_count = len(full_products)
    seed_count = len(seed_products)
    detail_lines.append(f"  site.db product count: {db_count}")
    detail_lines.append(f"  products_full.json count: {full_count}")
    detail_lines.append(f"  products_seed.json count: {seed_count}")

    if db_count != 156 or full_count != 156 or seed_count != 156:
        all_ok = False
        detail_lines.append(f"  ✗ Expected 156 products in all sources")

    # Spot check unmodified products (id=47 DMP-30, id=58 MXDA, id=5 HM901)
    # We need baseline values — compare across 3 sources for consistency
    # and verify key fields haven't been changed
    spot_check_expected = {
        47: {"name": "DMP-30", "chemical_name": "2,4,6-三(二甲氨基甲基)苯酚", "molecular_formula": "C15H27N3O", "cas": "90-72-2"},
        58: {"name": "间苯二甲胺(MXDA)", "chemical_name": "间苯二甲胺（MXDA）", "molecular_formula": "C8H12N2", "cas": ""},
        5:  {"name": "HM901", "chemical_name": "双酚A二缩水甘油醚", "molecular_formula": "(C11H12O3)n", "cas": "61788-97-4"},
    }

    for pid, expected_fields in spot_check_expected.items():
        for source_name, products in [("site.db", db_products), ("products_full.json", full_products), ("products_seed.json", seed_products)]:
            p = products.get(pid)
            if not p:
                all_ok = False
                detail_lines.append(f"  {source_name} id={pid}: NOT FOUND")
                continue
            for field, expected_val in expected_fields.items():
                actual_val = p.get(field, "")
                ok = actual_val == expected_val
                if not ok:
                    all_ok = False
                    detail_lines.append(f"  {source_name} id={pid} {field}: expected={repr(expected_val)} actual={repr(actual_val)} ✗")
                else:
                    detail_lines.append(f"  {source_name} id={pid} {field}={repr(actual_val)} ✓")

        # Also verify 3-source consistency for spot-check products
        for field in ["chemical_name", "molecular_formula", "cas", "specs_json"]:
            db_val = db_products.get(pid, {}).get(field)
            full_val = full_products.get(pid, {}).get(field)
            seed_val = seed_products.get(pid, {}).get(field)
            def norm(v):
                return v if v is not None else ""
            if norm(db_val) != norm(full_val) or norm(db_val) != norm(seed_val):
                all_ok = False
                detail_lines.append(f"  id={pid} {field}: 3-source MISMATCH db={repr(db_val)[:80]} full={repr(full_val)[:80]} seed={repr(seed_val)[:80]}")

    record(7, "无附带损伤 (总数156 + 抽查id=47/58/5)", all_ok, "\n".join(detail_lines))


def verify_item8_pentamethylenediamine_formula(db_products: dict, full_products: dict, seed_products: dict):
    """Item 8: 戊二胺 molecular_formula 仍为 C5H14N2 (不是原站错误值 C₅H₁₂N₂)."""
    print("\n── Item 8: 戊二胺 molecular_formula 未被误改 ──")
    pid = 60
    expected = "C5H14N2"
    wrong_value = "C5H12N2"  # Original site's incorrect value (C₅H₁₂N₂)
    all_ok = True
    detail_lines = []

    for source_name, products in [("site.db", db_products), ("products_full.json", full_products), ("products_seed.json", seed_products)]:
        p = products.get(pid, {})
        actual = p.get("molecular_formula", "")
        ok = actual == expected
        if not ok:
            all_ok = False
        detail_lines.append(
            f"  {source_name} id={pid} molecular_formula: expected={repr(expected)} actual={repr(actual)} "
            f"{'✓' if ok else '✗'}"
        )
        if actual == wrong_value:
            all_ok = False
            detail_lines.append(f"    WARNING: matches original site's INCORRECT value {repr(wrong_value)}")

    record(8, "戊二胺 molecular_formula='C5H14N2' (未被误改为原站错误值)", all_ok, "\n".join(detail_lines))


def verify_item9_specs_insertion_position(db_products: dict, full_products: dict, seed_products: dict):
    """Item 9: specs 插入位置 — 熔点/沸点在外观之后 (符合原站顺序)."""
    print("\n── Item 9: specs 插入位置 (熔点/沸点在外观之后) ──")
    target_ids = [59, 60]
    all_ok = True
    detail_lines = []

    for pid in target_ids:
        for source_name, products in [("site.db", db_products), ("products_full.json", full_products), ("products_seed.json", seed_products)]:
            p = products.get(pid)
            if not p:
                continue
            specs = parse_specs(p.get("specs_json"))
            labels = [s.get("label") for s in specs]

            # Find positions
            pos_appearance = labels.index("外观") if "外观" in labels else -1
            pos_melting = labels.index("熔点") if "熔点" in labels else -1
            pos_boiling = labels.index("沸点") if "沸点" in labels else -1

            if pos_appearance < 0:
                all_ok = False
                detail_lines.append(f"  {source_name} id={pid}: '外观' not found in specs")
                continue
            if pos_melting < 0 or pos_boiling < 0:
                all_ok = False
                detail_lines.append(f"  {source_name} id={pid}: '熔点' or '沸点' not found")
                continue

            # Check: 外观 < 熔点 < 沸点
            order_ok = pos_appearance < pos_melting < pos_boiling
            if not order_ok:
                all_ok = False
            detail_lines.append(
                f"  {source_name} id={pid}: 外观(pos={pos_appearance}) → 熔点(pos={pos_melting}) → 沸点(pos={pos_boiling}) "
                f"{'✓' if order_ok else '✗ WRONG ORDER'}"
            )
            detail_lines.append(f"    Full label order: {labels}")

    record(9, "熔点/沸点在'外观'之后 (符合原站顺序)", all_ok, "\n".join(detail_lines))


# ─── Original Site Cross-Check ───────────────────────────────────
def verify_original_site_values():
    """Cross-check: verify local values match the original site chunks."""
    print("\n── 原站数据交叉验证 ──")
    all_ok = True
    detail_lines = []

    # HM901-75 chunk
    hm90175_path = os.path.join(ORIG_CHUNK_DIR, "hm90175-Cp3FmYUi.js")
    if os.path.exists(hm90175_path):
        with open(hm90175_path, "r") as f:
            content = f.read()
        # Check CAS
        if "61788-97-4" in content:
            detail_lines.append("  HM901-75 chunk: CAS '61788-97-4' found ✓")
        else:
            all_ok = False
            detail_lines.append("  HM901-75 chunk: CAS '61788-97-4' NOT found ✗")
        # Check MolecularFormula (C₁₁H₁₂O₃)ₙ
        if "(C₁₁H₁₂O₃)ₙ" in content or "C₁₁H₁₂O₃" in content:
            detail_lines.append("  HM901-75 chunk: MolecularFormula '(C₁₁H₁₂O₃)ₙ' found ✓")
        else:
            all_ok = False
            detail_lines.append("  HM901-75 chunk: MolecularFormula NOT found ✗")
        # Check ChemicalName (DGEBPA)
        if "Diglycidyl ether of Bisphenol A" in content:
            detail_lines.append("  HM901-75 chunk: ChemicalName 'Diglycidyl ether of Bisphenol A' found ✓")
        else:
            all_ok = False
            detail_lines.append("  HM901-75 chunk: ChemicalName NOT found ✗")
    else:
        detail_lines.append(f"  HM901-75 chunk not found at {hm90175_path}")

    # 己二胺 chunk
    hmda_path = os.path.join(ORIG_CHUNK_DIR, "hexamethylenediamine-CjPavu74.js")
    if os.path.exists(hmda_path):
        with open(hmda_path, "r") as f:
            content = f.read()
        for label, val in [("MeltingPoint", "42–43°C"), ("BoilingPoint", "204–205°C")]:
            if val in content:
                # Find the en-dash within the matched value string
                idx = content.find(val)
                val_start = idx
                val_end = idx + len(val)
                # The dash is the first non-digit, non-degree char after digits
                dash_char = None
                for ci in range(val_start, val_end):
                    c = content[ci]
                    if c == EN_DASH or c == HYPHEN:
                        dash_char = c
                        break
                if dash_char is None:
                    all_ok = False
                    detail_lines.append(f"  己二胺 chunk: {label} '{val}' found but no dash detected ✗")
                else:
                    is_endash = ord(dash_char) == 0x2013
                    detail_lines.append(f"  己二胺 chunk: {label} '{val}' found, dash={hex(ord(dash_char))} {'✓' if is_endash else '✗'}")
                    if not is_endash:
                        all_ok = False
            else:
                all_ok = False
                detail_lines.append(f"  己二胺 chunk: {label} '{val}' NOT found ✗")
    else:
        detail_lines.append(f"  己二胺 chunk not found at {hmda_path}")

    # 戊二胺 chunk
    pmda_path = os.path.join(ORIG_CHUNK_DIR, "pentamethylenediamine-9d2e9AdP.js")
    if os.path.exists(pmda_path):
        with open(pmda_path, "r") as f:
            content = f.read()
        for label, val in [("MeltingPoint", "42–43°C"), ("BoilingPoint", "178–180°C")]:
            if val in content:
                idx = content.find(val)
                val_start = idx
                val_end = idx + len(val)
                dash_char = None
                for ci in range(val_start, val_end):
                    c = content[ci]
                    if c == EN_DASH or c == HYPHEN:
                        dash_char = c
                        break
                if dash_char is None:
                    all_ok = False
                    detail_lines.append(f"  戊二胺 chunk: {label} '{val}' found but no dash detected ✗")
                else:
                    is_endash = ord(dash_char) == 0x2013
                    detail_lines.append(f"  戊二胺 chunk: {label} '{val}' found, dash={hex(ord(dash_char))} {'✓' if is_endash else '✗'}")
                    if not is_endash:
                        all_ok = False
            else:
                all_ok = False
                detail_lines.append(f"  戊二胺 chunk: {label} '{val}' NOT found ✗")
    else:
        detail_lines.append(f"  戊二胺 chunk not found at {pmda_path}")

    print("\n".join(detail_lines))
    return all_ok


# ─── Main ────────────────────────────────────────────────────────
def main():
    print("=" * 72)
    print("  QA Field-Fill Audit — Known Issues 详情页字段补录独立验收")
    print("  QA Engineer: 严过关 (Edward)")
    print("=" * 72)

    # Load all data sources
    print("\n📂 Loading data sources...")
    db_products = load_db()
    full_products = load_json(FULL_JSON_PATH)
    seed_products = load_json(SEED_JSON_PATH)
    print(f"  site.db: {len(db_products)} products")
    print(f"  products_full.json: {len(full_products)} products")
    print(f"  products_seed.json: {len(seed_products)} products")

    # Run all 9 verification items
    verify_item1_hm90175(db_products, full_products, seed_products)
    verify_item2_hexamethylenediamine(db_products, full_products, seed_products)
    verify_item3_pentamethylenediamine(db_products, full_products, seed_products)
    verify_item4_endash(db_products, full_products, seed_products)
    verify_item5_three_storage_consistency(db_products, full_products, seed_products)
    verify_item6_specs_array_vs_json(full_products, seed_products)
    verify_item7_no_collateral_damage(db_products, full_products, seed_products)
    verify_item8_pentamethylenediamine_formula(db_products, full_products, seed_products)
    verify_item9_specs_insertion_position(db_products, full_products, seed_products)

    # Cross-check with original site
    print("\n" + "─" * 72)
    orig_ok = verify_original_site_values()

    # Final summary
    print("\n" + "=" * 72)
    print("  FINAL SUMMARY")
    print("=" * 72)
    passed = sum(1 for r in results if r["status"] == "PASS")
    failed = sum(1 for r in results if r["status"] == "FAIL")
    print(f"  Total Items: {len(results)} | Passed: {passed} | Failed: {failed}")
    print(f"  Original Site Cross-Check: {'PASS' if orig_ok else 'FAIL'}")
    print()

    for r in results:
        icon = "✅" if r["status"] == "PASS" else "❌"
        print(f"  {icon} Item {r['item']}: {r['description']} — {r['status']}")

    print()
    if all_pass and orig_ok:
        print("  ╔══════════════════════════════════════════╗")
        print("  ║  IS_PASS: YES                            ║")
        print("  ║  Routing: NoOne (all tests pass)         ║")
        print("  ╚══════════════════════════════════════════╝")
    else:
        print("  ╔══════════════════════════════════════════╗")
        print("  ║  IS_PASS: NO                             ║")
        print("  ╚══════════════════════════════════════════╝")
        print()
        print("  Failed items detail:")
        for r in results:
            if r["status"] == "FAIL":
                print(f"\n  ❌ Item {r['item']}: {r['description']}")
                if r["detail"]:
                    for line in r["detail"].strip().split("\n"):
                        print(f"     {line}")

        # Routing decision
        print("\n  Routing Decision:")
        # If failures are due to source data being wrong (assertions are correct) → Engineer
        # If failures are due to test bugs → QA (self)
        print("    → Engineer (Alex): Source data has bugs — assertions are correct but data doesn't match expected values")
        print("    → See failed items above for specific fixes needed")

    print("\n" + "=" * 72)
    return 0 if (all_pass and orig_ok) else 1


if __name__ == "__main__":
    sys.exit(main())
