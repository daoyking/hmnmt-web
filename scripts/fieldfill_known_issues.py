#!/usr/bin/env python3
"""
fieldfill_known_issues.py
=========================
补录 3 款产品的详情页字段缺口：

1. HM901-75 (id=31): 填充 chemical_name / molecular_formula / cas 三个空列
2. 己二胺 (id=59): specs 新增 熔点 / 沸点（插在"外观"之后）
3. 戊二胺 (id=60): specs 新增 熔点 / 沸点（插在"外观"之后）

三存储同步：site.db, products_full.json, products_seed.json
"""

import json
import os
import shutil
import sqlite3
import sys
from datetime import datetime

# ── 路径常量 ──────────────────────────────────────────────
PROJECT_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BACKEND_DIR = os.path.join(PROJECT_ROOT, "backend")
DB_PATH = os.path.join(BACKEND_DIR, "site.db")
FULL_JSON_PATH = os.path.join(BACKEND_DIR, "products_full.json")
SEED_JSON_PATH = os.path.join(BACKEND_DIR, "products_seed.json")

# ── 目标产品 ID ───────────────────────────────────────────
ID_HM901_75 = 31
ID_HEXAMETHYLENEDIAMINE = 59
ID_PENTAMETHYLENEDIAMINE = 60

# ── en-dash 常量 (U+2013) ─────────────────────────────────
EN_DASH = "\u2013"

# ── 新增 spec 模板 ────────────────────────────────────────
# source 用 "original"（与现有所有 spec 一致）
# pending_verification 用 false（与现有所有 spec 一致）
NEW_SPECS = {
    ID_HEXAMETHYLENEDIAMINE: [
        {
            "label": "熔点",
            "unit": "",
            "value": f"42{EN_DASH}43\u00b0C",
            "source": "original",
            "pending_verification": False,
        },
        {
            "label": "沸点",
            "unit": "",
            "value": f"204{EN_DASH}205\u00b0C",
            "source": "original",
            "pending_verification": False,
        },
    ],
    ID_PENTAMETHYLENEDIAMINE: [
        {
            "label": "熔点",
            "unit": "",
            "value": f"42{EN_DASH}43\u00b0C",
            "source": "original",
            "pending_verification": False,
        },
        {
            "label": "沸点",
            "unit": "",
            "value": f"178{EN_DASH}180\u00b0C",
            "source": "original",
            "pending_verification": False,
        },
    ],
}

# HM901-75 要填充的列值
HM901_75_UPDATES = {
    "chemical_name": "双酚A二缩水甘油醚",
    "molecular_formula": "(C11H12O3)n",
    "cas": "61788-97-4",
}


# ══════════════════════════════════════════════════════════
#  工具函数
# ══════════════════════════════════════════════════════════

def compact_json(obj: list | dict) -> str:
    """生成与 DB 中 specs_json 一致的紧凑 JSON 字符串。"""
    return json.dumps(obj, ensure_ascii=False, separators=(",", ":"))


def backup_files() -> str:
    """备份三个文件到 backend/*.bak-fieldfill-<timestamp>"""
    ts = datetime.now().strftime("%Y%m%d-%H%M%S")
    files = [DB_PATH, FULL_JSON_PATH, SEED_JSON_PATH]
    for fpath in files:
        bak = f"{fpath}.bak-fieldfill-{ts}"
        shutil.copy2(fpath, bak)
        print(f"  [备份] {os.path.basename(fpath)} -> {os.path.basename(bak)}")
    return ts


# ══════════════════════════════════════════════════════════
#  更新 site.db
# ══════════════════════════════════════════════════════════

def update_db():
    """更新 SQLite 数据库中的 3 款产品。"""
    conn = sqlite3.connect(DB_PATH)
    cur = conn.cursor()

    # ── 产品 1: HM901-75 (id=31) ──
    print("\n[DB] 更新 HM901-75 (id=31) 列值...")
    for col, val in HM901_75_UPDATES.items():
        cur.execute(
            f"UPDATE products SET {col} = ? WHERE id = ?",
            (val, ID_HM901_75),
        )
        print(f"  {col}: '' -> '{val}'")

    # ── 产品 2 & 3: 己二胺 / 戊二胺 ──
    for pid, new_specs in NEW_SPECS.items():
        # 读取当前 specs_json
        cur.execute("SELECT name, specs_json FROM products WHERE id = ?", (pid,))
        row = cur.fetchone()
        if not row:
            print(f"  [错误] 找不到 id={pid} 的产品")
            continue
        name, specs_json_str = row
        specs = json.loads(specs_json_str)

        # 找到"外观"的索引，在其后插入新 spec
        insert_idx = None
        for i, s in enumerate(specs):
            if s.get("label") == "外观":
                insert_idx = i + 1
                break
        if insert_idx is None:
            insert_idx = len(specs)  # fallback: 追加到末尾
            print(f"  [警告] {name} 未找到'外观'，追加到末尾")

        # 插入新 spec
        for j, ns in enumerate(new_specs):
            specs.insert(insert_idx + j, ns)

        # 写回 DB
        new_specs_json = compact_json(specs)
        cur.execute(
            "UPDATE products SET specs_json = ? WHERE id = ?",
            (new_specs_json, pid),
        )
        print(f"\n[DB] 更新 {name} (id={pid}) specs_json:")
        for ns in new_specs:
            print(f"  + {ns['label']}: {ns['value']}")

    conn.commit()
    conn.close()
    print("\n[DB] 数据库更新完成。")


# ══════════════════════════════════════════════════════════
#  更新 JSON 文件
# ══════════════════════════════════════════════════════════

def update_json_file(json_path: str):
    """更新 products_full.json 或 products_seed.json。"""
    fname = os.path.basename(json_path)
    with open(json_path, "r", encoding="utf-8") as f:
        data = json.load(f)

    # 构建 name -> item 映射
    target_names = {"HM901-75", "己二胺(1,6-己二胺)", "戊二胺(1,5-戊二胺)"}

    for item in data:
        name = item.get("name", "")
        if name not in target_names:
            continue

        # ── 产品 1: HM901-75 ──
        if name == "HM901-75":
            for col, val in HM901_75_UPDATES.items():
                old_val = item.get(col, "")
                item[col] = val
                print(f"  [{fname}] HM901-75.{col}: '{old_val}' -> '{val}'")

        # ── 产品 2 & 3: 己二胺 / 戊二胺 ──
        if name in ("己二胺(1,6-己二胺)", "戊二胺(1,5-戊二胺)"):
            # 确定 product id
            if name == "己二胺(1,6-己二胺)":
                pid = ID_HEXAMETHYLENEDIAMINE
            else:
                pid = ID_PENTAMETHYLENEDIAMINE

            new_specs = NEW_SPECS[pid]
            specs = item.get("specs", [])

            # 找到"外观"的索引
            insert_idx = None
            for i, s in enumerate(specs):
                if s.get("label") == "外观":
                    insert_idx = i + 1
                    break
            if insert_idx is None:
                insert_idx = len(specs)

            # 插入新 spec
            for j, ns in enumerate(new_specs):
                specs.insert(insert_idx + j, ns)

            # 同步 specs 和 specs_json
            item["specs"] = specs
            item["specs_json"] = compact_json(specs)
            print(f"  [{fname}] {name}: 新增 {len(new_specs)} 项 spec")

    # 写回文件（保持 2-space 缩进格式）
    with open(json_path, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
        f.write("\n")  # 末尾换行

    print(f"  [{fname}] 文件已保存。")


def update_jsons():
    """更新 products_full.json 和 products_seed.json。"""
    print("\n[JSON] 更新 products_full.json...")
    update_json_file(FULL_JSON_PATH)
    print("\n[JSON] 更新 products_seed.json...")
    update_json_file(SEED_JSON_PATH)


# ══════════════════════════════════════════════════════════
#  验证
# ══════════════════════════════════════════════════════════

def verify() -> bool:
    """验证三存储一致性，返回 IS_PASS。"""
    results = []
    checks_passed = 0
    checks_total = 0

    def check(condition: bool, desc: str):
        nonlocal checks_passed, checks_total
        checks_total += 1
        status = "PASS" if condition else "FAIL"
        if condition:
            checks_passed += 1
        results.append(f"  [{status}] {desc}")
        return condition

    # ── 读取三存储 ──
    conn = sqlite3.connect(DB_PATH)
    cur = conn.cursor()

    # 1. HM901-75 列值验证
    print("\n[验证] 1. HM901-75 (id=31) 列值...")
    cur.execute(
        "SELECT chemical_name, molecular_formula, cas FROM products WHERE id = ?",
        (ID_HM901_75,),
    )
    row = cur.fetchone()
    cn, mf, cas = row
    check(cn == "双酚A二缩水甘油醚", f"chemical_name = '{cn}' (期望 '双酚A二缩水甘油醚')")
    check(mf == "(C11H12O3)n", f"molecular_formula = '{mf}' (期望 '(C11H12O3)n')")
    check(cas == "61788-97-4", f"cas = '{cas}' (期望 '61788-97-4')")

    # 2. 己二胺 specs_json 验证
    print("\n[验证] 2. 己二胺 (id=59) specs_json...")
    cur.execute("SELECT specs_json FROM products WHERE id = ?", (ID_HEXAMETHYLENEDIAMINE,))
    sj59 = cur.fetchone()[0]
    specs59 = json.loads(sj59)
    labels59 = [s["label"] for s in specs59]
    melting59 = [s for s in specs59 if s["label"] == "熔点"]
    boiling59 = [s for s in specs59 if s["label"] == "沸点"]
    check("熔点" in labels59, "specs 含'熔点'项")
    check("沸点" in labels59, "specs 含'沸点'项")
    if melting59:
        check(
            melting59[0]["value"] == f"42{EN_DASH}43\u00b0C",
            f"熔点值 = '{melting59[0]['value']}' (期望 '42{EN_DASH}43°C', en-dash)",
        )
        check(melting59[0]["value"].count(EN_DASH) == 1, "熔点值使用 en-dash (U+2013)")
    else:
        check(False, "熔点项不存在，无法验证值")
    if boiling59:
        check(
            boiling59[0]["value"] == f"204{EN_DASH}205\u00b0C",
            f"沸点值 = '{boiling59[0]['value']}' (期望 '204{EN_DASH}205°C', en-dash)",
        )
        check(boiling59[0]["value"].count(EN_DASH) == 1, "沸点值使用 en-dash (U+2013)")
    else:
        check(False, "沸点项不存在，无法验证值")
    # 验证插入位置：熔点和沸点紧跟在外观之后
    if "外观" in labels59 and "熔点" in labels59 and "沸点" in labels59:
        ext_idx = labels59.index("外观")
        melt_idx = labels59.index("熔点")
        boil_idx = labels59.index("沸点")
        check(melt_idx == ext_idx + 1, f"熔点在外观之后 (外观={ext_idx}, 熔点={melt_idx})")
        check(boil_idx == ext_idx + 2, f"沸点在熔点之后 (沸点={boil_idx})")

    # 3. 戊二胺 specs_json 验证
    print("\n[验证] 3. 戊二胺 (id=60) specs_json...")
    cur.execute("SELECT specs_json FROM products WHERE id = ?", (ID_PENTAMETHYLENEDIAMINE,))
    sj60 = cur.fetchone()[0]
    specs60 = json.loads(sj60)
    labels60 = [s["label"] for s in specs60]
    melting60 = [s for s in specs60 if s["label"] == "熔点"]
    boiling60 = [s for s in specs60 if s["label"] == "沸点"]
    check("熔点" in labels60, "specs 含'熔点'项")
    check("沸点" in labels60, "specs 含'沸点'项")
    if melting60:
        check(
            melting60[0]["value"] == f"42{EN_DASH}43\u00b0C",
            f"熔点值 = '{melting60[0]['value']}' (期望 '42{EN_DASH}43°C', en-dash)",
        )
    else:
        check(False, "熔点项不存在")
    if boiling60:
        check(
            boiling60[0]["value"] == f"178{EN_DASH}180\u00b0C",
            f"沸点值 = '{boiling60[0]['value']}' (期望 '178{EN_DASH}180°C', en-dash)",
        )
    else:
        check(False, "沸点项不存在")
    if "外观" in labels60 and "熔点" in labels60 and "沸点" in labels60:
        ext_idx = labels60.index("外观")
        melt_idx = labels60.index("熔点")
        boil_idx = labels60.index("沸点")
        check(melt_idx == ext_idx + 1, f"熔点在外观之后 (外观={ext_idx}, 熔点={melt_idx})")
        check(boil_idx == ext_idx + 2, f"沸点在熔点之后 (沸点={boil_idx})")

    # 4. 三存储一致性
    print("\n[验证] 4. 三存储一致性...")
    target_ids = [ID_HM901_75, ID_HEXAMETHYLENEDIAMINE, ID_PENTAMETHYLENEDIAMINE]

    # 读取 DB 全部数据
    cur.execute(
        "SELECT id, name, specs_json, chemical_name, molecular_formula, cas FROM products"
    )
    db_rows = {row[0]: row for row in cur.fetchall()}
    conn.close()

    # 读取 JSON 文件
    with open(FULL_JSON_PATH, "r", encoding="utf-8") as f:
        full_data = json.load(f)
    with open(SEED_JSON_PATH, "r", encoding="utf-8") as f:
        seed_data = json.load(f)

    # JSON 中没有 id 字段，用 name 匹配
    full_by_name = {item["name"]: item for item in full_data}
    seed_by_name = {item["name"]: item for item in seed_data}

    for pid in target_ids:
        db_row = db_rows[pid]
        db_name = db_row[1]
        db_sj = db_row[2]
        db_cn = db_row[3] or ""
        db_mf = db_row[4] or ""
        db_cas = db_row[5] or ""

        # full_json
        full_item = full_by_name.get(db_name)
        seed_item = seed_by_name.get(db_name)

        check(full_item is not None, f"products_full.json 含 '{db_name}'")
        check(seed_item is not None, f"products_seed.json 含 '{db_name}'")

        if full_item:
            # specs_json 一致
            check(
                db_sj == full_item["specs_json"],
                f"DB.specs_json == full.specs_json ({db_name})",
            )
            # specs 数组与 specs_json 一致
            check(
                json.loads(full_item["specs_json"]) == full_item["specs"],
                f"full.specs == full.specs_json ({db_name})",
            )
            # chemical_name / molecular_formula / cas 一致
            check(
                db_cn == full_item.get("chemical_name", ""),
                f"DB.chemical_name == full.chemical_name ({db_name}): '{db_cn}' vs '{full_item.get('chemical_name', '')}'",
            )
            check(
                db_mf == full_item.get("molecular_formula", ""),
                f"DB.molecular_formula == full.molecular_formula ({db_name}): '{db_mf}' vs '{full_item.get('molecular_formula', '')}'",
            )
            check(
                db_cas == full_item.get("cas", ""),
                f"DB.cas == full.cas ({db_name}): '{db_cas}' vs '{full_item.get('cas', '')}'",
            )

        if seed_item:
            check(
                db_sj == seed_item["specs_json"],
                f"DB.specs_json == seed.specs_json ({db_name})",
            )
            check(
                json.loads(seed_item["specs_json"]) == seed_item["specs"],
                f"seed.specs == seed.specs_json ({db_name})",
            )
            check(
                db_cn == seed_item.get("chemical_name", ""),
                f"DB.chemical_name == seed.chemical_name ({db_name})",
            )
            check(
                db_mf == seed_item.get("molecular_formula", ""),
                f"DB.molecular_formula == seed.molecular_formula ({db_name})",
            )
            check(
                db_cas == seed_item.get("cas", ""),
                f"DB.cas == seed.cas ({db_name})",
            )

        # full == seed
        if full_item and seed_item:
            check(
                full_item["specs_json"] == seed_item["specs_json"],
                f"full.specs_json == seed.specs_json ({db_name})",
            )
            check(
                full_item["specs"] == seed_item["specs"],
                f"full.specs == seed.specs ({db_name})",
            )

    # 5. 产品总数未变 + 抽查未改动产品
    print("\n[验证] 5. 产品总数 & 未改动产品抽查...")
    check(len(full_data) == 156, f"products_full.json 产品数 = {len(full_data)} (期望 156)")
    check(len(seed_data) == 156, f"products_seed.json 产品数 = {len(seed_data)} (期望 156)")
    check(len(db_rows) == 156, f"site.db 产品数 = {len(db_rows)} (期望 156)")

    # 抽查 3 款未改动产品（id=1, id=10, id=100 随机选择）
    sample_ids = [1, 10, 100]
    conn = sqlite3.connect(DB_PATH)
    cur = conn.cursor()
    for sid in sample_ids:
        cur.execute(
            "SELECT name, specs_json, chemical_name, molecular_formula, cas FROM products WHERE id = ?",
            (sid,),
        )
        row = cur.fetchone()
        if not row:
            check(False, f"抽查产品 id={sid} 不存在")
            continue
        s_name, s_sj, s_cn, s_mf, s_cas = row
        s_full = full_by_name.get(s_name)
        s_seed = seed_by_name.get(s_name)
        if s_full:
            check(
                s_sj == s_full["specs_json"],
                f"抽查 {s_name} (id={sid}): DB.specs_json == full.specs_json",
            )
        if s_seed:
            check(
                s_sj == s_seed["specs_json"],
                f"抽查 {s_name} (id={sid}): DB.specs_json == seed.specs_json",
            )
    conn.close()

    # 6. 戊二胺 molecular_formula 未被改动
    print("\n[验证] 6. 戊二胺 molecular_formula 未被改动...")
    check(
        full_by_name["戊二胺(1,5-戊二胺)"].get("molecular_formula") == "C5H14N2",
        "戊二胺 molecular_formula = 'C5H14N2' (未被改动)",
    )

    # ── 输出结果 ──
    print("\n" + "=" * 60)
    for r in results:
        print(r)
    print("=" * 60)
    print(f"\n检查通过: {checks_passed}/{checks_total}")
    is_pass = checks_passed == checks_total
    print(f"\nIS_PASS: {'YES' if is_pass else 'NO'}")
    return is_pass


# ══════════════════════════════════════════════════════════
#  主函数
# ══════════════════════════════════════════════════════════

def main():
    print("=" * 60)
    print("fieldfill_known_issues.py — 补录 3 款产品字段缺口")
    print("=" * 60)

    # Step 1: 备份
    print("\n[Step 1] 备份三存储文件...")
    backup_files()

    # Step 2: 更新 site.db
    print("\n[Step 2] 更新 site.db...")
    update_db()

    # Step 3: 更新 JSON 文件
    print("\n[Step 3] 更新 JSON 文件...")
    update_jsons()

    # Step 4: 验证
    print("\n[Step 4] 验证三存储一致性...")
    is_pass = verify()

    return 0 if is_pass else 1


if __name__ == "__main__":
    sys.exit(main())
