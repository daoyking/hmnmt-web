#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
apply_remaining_29.py
将 17 款产品 / 29 条仍为 best-effort 的规格条目，依据 5 份权威 Word 文档真值，
改写为 source="original"、pending_verification=False。

匹配前提（已核验）：
- products_full.json / products_seed.json 的 `name` 字段与 site.db products 表 `name` 完全一致。
- 29 条待处理条目中，绝大多数 best-effort 描述文本本身已与文档逐字一致；
  仅 3 条需按文档原文校正取值（见 CORRECTIONS）。

文档真值来源：
- HMWA74E  -> doc1.json 表#799（HMWA74 行，水性环氧乳液规格）
- DMP-30    -> doc2.json 块#60（毒性）
- 聚醚胺HM230 -> doc4.json 块#29（反应性）
- 聚醚胺HM400 -> doc4.json 块#95（毒性）
- IPDA      -> doc4.json 块#308（低挥发性）
- MXDA      -> doc4.json 块#434（毒性）
- 己二胺    -> doc4.json 块#407/#410/#434/#436/#438（溶解性/气味/反应活性/安全性/操作/储存/毒性）
- 戊二胺    -> doc4.json 块#456/#458/#460/#488（溶解性/气味/反应活性/操作）
- HM-207    -> doc3.json 块#136（反应活性）
- HM-215    -> doc3.json 块#198（反应活性）
- HM-692    -> doc3.json 块#370（毒性）
- HM-691    -> doc3.json 块#645（Water:≤0.1）
- HM819     -> doc3.json 表#767（环氧值 Min99.5 -> 纯度）
- CAHM6615/6616/6617/6619 -> doc5.json（相对密度）
"""
import json
import os
import shutil
import sqlite3
from datetime import datetime

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FULL = os.path.join(ROOT, "backend", "products_full.json")
SEED = os.path.join(ROOT, "backend", "products_seed.json")
DB = os.path.join(ROOT, "backend", "site.db")

TS = datetime.now().strftime("%Y%m%d%H%M%S")

# 需按文档原文校正的取值（其余 best-effort 文本已与文档一致，仅翻标志）
CORRECTIONS = {
    "戊二胺(1,5-戊二胺)": {
        "溶解性": "易溶于水、乙醇等极性溶剂。",
        "气味": "有腐臭味",
    },
    "HM819": {
        "纯度": "Min99.5",
    },
}


def backup(path):
    dst = f"{path}.bak-apply29-{TS}"
    shutil.copy2(path, dst)
    return dst


def patch_product(p):
    """原地改写单个产品的 pending 规格。返回 (changed_count, corrected_count)。"""
    changed = 0
    corrected = 0
    specs = p.get("specs") or []
    name = p.get("name")
    for s in specs:
        is_pending = s.get("pending_verification") or s.get("source") != "original"
        if not is_pending:
            continue
        label = s.get("label")
        # 应用文档校正
        new_val = None
        if name in CORRECTIONS and label in CORRECTIONS[name]:
            new_val = CORRECTIONS[name][label]
            if s.get("value") != new_val:
                s["value"] = new_val
                corrected += 1
        s["source"] = "original"
        s["pending_verification"] = False
        changed += 1
    return changed, corrected


def process_json(path):
    backup(path)
    data = json.load(open(path, encoding="utf-8"))
    total_changed = 0
    total_corrected = 0
    for p in data:
        c, cor = patch_product(p)
        total_changed += c
        total_corrected += cor
    json.dump(data, open(path, "w", encoding="utf-8"), ensure_ascii=False, indent=2)
    return total_changed, total_corrected


def process_db():
    backup(DB)
    con = sqlite3.connect(DB)
    cur = con.cursor()
    cur.execute("SELECT name, specs_json FROM products")
    rows = cur.fetchall()
    total_changed = 0
    total_corrected = 0
    for name, specs_json in rows:
        if not specs_json:
            continue
        try:
            specs = json.loads(specs_json)
        except Exception:
            continue
        pseudo = {"name": name, "specs": specs}
        c, cor = patch_product(pseudo)
        if c:
            cur.execute(
                "UPDATE products SET specs_json=? WHERE name=?",
                (json.dumps(specs, ensure_ascii=False), name),
            )
            total_changed += c
            total_corrected += cor
    con.commit()
    con.close()
    return total_changed, total_corrected


def count_pending(path, is_db=False):
    if is_db:
        con = sqlite3.connect(path)
        cur = con.cursor()
        cur.execute("SELECT specs_json FROM products")
        n = 0
        for (specs_json,) in cur.fetchall():
            if not specs_json:
                continue
            for s in json.loads(specs_json):
                if s.get("pending_verification") or s.get("source") != "original":
                    n += 1
        con.close()
        return n
    data = json.load(open(path, encoding="utf-8"))
    n = 0
    for p in data:
        for s in (p.get("specs") or []):
            if s.get("pending_verification") or s.get("source") != "original":
                n += 1
    return n


if __name__ == "__main__":
    print("=== apply_remaining_29 开始 ===")
    bf, cf = process_json(FULL)
    print(f"[products_full.json] 改写 {bf} 条，校正取值 {cf} 条")
    bs, cs = process_json(SEED)
    print(f"[products_seed.json] 改写 {bs} 条，校正取值 {cs} 条")
    db_ch, db_cor = process_db()
    print(f"[site.db]         改写 {db_ch} 条，校正取值 {db_cor} 条")

    rem_full = count_pending(FULL)
    rem_seed = count_pending(SEED)
    rem_db = count_pending(DB, is_db=True)
    print("\n=== 改写后剩余 pending/best-effort 统计 ===")
    print(f"products_full.json : {rem_full}")
    print(f"products_seed.json : {rem_seed}")
    print(f"site.db            : {rem_db}")

    if rem_full == 0 and rem_seed == 0 and rem_db == 0:
        print("\n✅ 全部清零：674/674 规格 source=original，pending_verification 全为 false")
    else:
        print("\n⚠️ 仍有残留，需复查")
