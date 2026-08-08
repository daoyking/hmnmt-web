#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""QA 独立审计（第二部分）：逐规格核对 + 三存储一致性。

对本地 14 个「列表型」子系列，把原站表格逐行逐列展开为 (label, unit, value)，
与本地 `specs` 数组做集合级比对，输出差异清单。

Author: Edward (QA Engineer)
"""

from __future__ import annotations

import json
import os
import re
import sqlite3
import sys
from collections import OrderedDict, defaultdict
from typing import Any, Dict, List, Optional, Set, Tuple

SCRIPT_DIR: str = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT: str = os.path.dirname(SCRIPT_DIR)
sys.path.insert(0, SCRIPT_DIR)

import orig_tables as ot  # noqa: E402

FULL_JSON: str = os.path.join(PROJECT_ROOT, "backend", "products_full.json")
SEED_JSON: str = os.path.join(PROJECT_ROOT, "backend", "products_seed.json")
SITE_DB: str = os.path.join(PROJECT_ROOT, "backend", "site.db")

#: 本地 sub_series -> (原站 chunk, 表序号)
SERIES_TO_TABLE: "OrderedDict[str, Tuple[str, int]]" = OrderedDict([
    ("氯醚树脂", ("chloroetherResin", 0)),
    ("多功能环氧树脂", ("hmEpoxyResin", 0)),
    ("酚醛环氧树脂", ("novolacEpoxyResin", 0)),
    ("丙烯酸树脂（溶剂型）", ("solventborne", 0)),
    ("丙烯酸树脂（热塑性）", ("thermoplastic", 0)),
    ("丙烯酸树脂（热固性）", ("thermosetting", 0)),
    ("水性醇酸树脂", ("waterborneAlkydResin", 0)),
    ("水性环氧树脂", ("waterborneEpoxyResin", 0)),
    ("高纯度活性稀释剂", ("highPurity", 0)),
    ("低卤素活性稀释剂", ("lowhalogen", 0)),
    ("单双以及多官能团特种稀释剂", ("monodiandmulti", 0)),
    ("聚醚胺固化剂", ("polyetheramine", 0)),
    ("酚醛胺固化剂", ("phenalkamine", 0)),
    ("脂环胺固化剂", ("cycloaliphaticAmine", 0)),
])

DASH_RE = re.compile(r"^[-—–‐﹣－\s]*$")

#: 原站表格中不属于「规格」的列（本地映射到独立字段而非 specs 数组）
FEATURE_PROPS: Tuple[str, ...] = ("keyFeatures", "features", "properties")
APPLICATION_PROPS: Tuple[str, ...] = (
    "mainApplications", "application", "applications", "remarks",
)
#: 化学名列 -> 本地 chemical_name 字段
CHEMNAME_PROPS: Tuple[str, ...] = ("chemicalNames", "chemicalName")


def norm_value(value: str) -> str:
    """归一化规格值用于宽松比对。

    Args:
        value: 原始值。

    Returns:
        归一化后的比对键。
    """
    text: str = str(value or "")
    table: Dict[str, str] = {
        "～": "-", "~": "-", "—": "-", "–": "-", "－": "-", "−": "-", "﹣": "-",
        "≤": "<=", "≥": ">=", "＜": "<", "＞": ">", "％": "%", "，": ",",
        "：": ":", "．": ".", "（": "(", "）": ")", "、": ",", "。": ".",
        "℃": "°C", "·": "", "；": ";",
    }
    for src, dst in table.items():
        text = text.replace(src, dst)
    text = re.sub(r"\s+", "", text)
    text = re.sub(r"(?i)max\.?", "MAX", text)
    text = re.sub(r"(?i)min\.?", "MIN", text)
    return text.rstrip(".,;").upper()


def norm_label(value: str) -> str:
    """归一化规格 label。

    Args:
        value: 原始 label。

    Returns:
        归一化 label。
    """
    return re.sub(r"\s+", "", str(value or "")).replace("黏", "粘").upper()


def is_blank(value: str) -> bool:
    """判断单元格是否为空 / 占位横线。

    Args:
        value: 单元格文本。

    Returns:
        True 表示无有效数据。
    """
    return not str(value or "").strip() or bool(DASH_RE.match(str(value)))


def orig_row_specs(
    table: ot.Table, row: "OrderedDict[str, str]", zh: Dict[str, Dict[str, str]]
) -> Tuple[List[Tuple[str, str]], str, str, str]:
    """把原站一行展开为 (规格序列, 特性文本, 应用文本, 化学名)。

    Args:
        table: 所属表。
        row: 数据行。
        zh: 中文词典。

    Returns:
        ([(label, value), ...], features, application, chemical_name)
        —— 规格序列按原站列序，跳过主键列 / 特性列 / 应用列 / 化学名列 / 空值。
    """
    specs: List[Tuple[str, str]] = []
    features: str = ""
    application: str = ""
    chem: str = ""
    key: str = table.key_prop
    for col in table.columns:
        val: str = table.resolve(row.get(col.prop, ""), zh)
        if col.prop == key:
            continue
        if col.prop in FEATURE_PROPS:
            features = val
            continue
        if col.prop in APPLICATION_PROPS:
            application = val
            continue
        if col.prop in CHEMNAME_PROPS:
            chem = val
            continue
        if is_blank(val):
            continue
        specs.append((norm_label(col.label(zh)), val))
    return specs, features, application, chem


def load_json(path: str) -> List[Dict[str, Any]]:
    """读取本地 JSON 产品数组。

    Args:
        path: 文件路径。

    Returns:
        产品列表。
    """
    with open(path, "r", encoding="utf-8") as fh:
        data: Any = json.load(fh)
    return data if isinstance(data, list) else data.get("products", [])


def load_db() -> Tuple[List[Dict[str, Any]], str]:
    """读取 site.db 产品表。

    Returns:
        (记录列表, 表名)
    """
    con = sqlite3.connect(SITE_DB)
    con.row_factory = sqlite3.Row
    try:
        names: List[str] = [
            r[0] for r in con.execute(
                "SELECT name FROM sqlite_master WHERE type='table'"
            ).fetchall()
        ]
        target: str = "products" if "products" in names else (
            "product" if "product" in names else ""
        )
        if not target:
            return [], ""
        return [dict(r) for r in con.execute(f"SELECT * FROM {target}").fetchall()], target
    finally:
        con.close()


def main() -> int:
    """执行规格核对与三存储一致性检查。

    Returns:
        进程退出码。
    """
    bundle: str = ot.load_decoded_bundle()
    zh, _en = ot.build_i18n(bundle)

    local: List[Dict[str, Any]] = load_json(FULL_JSON)
    by_series: Dict[str, List[Dict[str, Any]]] = defaultdict(list)
    for p in local:
        by_series[p.get("sub_series") or ""].append(p)

    print("=" * 78)
    print("【6】逐规格核对（14 个列表型子系列）")
    print("=" * 78)

    total_cmp: int = 0
    diff_products: List[str] = []
    row_count_issues: List[str] = []

    for series, (chunk, tidx) in SERIES_TO_TABLE.items():
        content: str = ot.load_chunk_content(chunk)
        tables: List[ot.Table] = ot.parse_chunk_tables(chunk, content)
        table: ot.Table = tables[tidx]
        orig_models: List[str] = table.models()
        loc_list: List[Dict[str, Any]] = by_series.get(series, [])
        loc_map: Dict[str, Dict[str, Any]] = {
            re.sub(r"^CA(?=HM)", "", p["name"]).replace("-", "").upper(): p
            for p in loc_list
        }

        print(f"\n--- {series}  (原站 {chunk}#t{tidx}: {len(orig_models)} 行 / "
              f"本地 {len(loc_list)} 款) ---")
        if len(orig_models) != len(loc_list):
            row_count_issues.append(
                f"{series}: 原站 {len(orig_models)} 行 vs 本地 {len(loc_list)} 款"
            )
            print(f"  !! 行数不一致：原站 {len(orig_models)} vs 本地 {len(loc_list)}")
            only_o = [m for m in orig_models
                      if m.replace('-', '').upper() not in loc_map]
            only_l = [p["name"] for p in loc_list
                      if re.sub(r'^CA(?=HM)', '', p['name']).replace('-', '').upper()
                      not in {m.replace('-', '').upper() for m in orig_models}]
            if only_o:
                print(f"     原站独有: {only_o}")
            if only_l:
                print(f"     本地独有: {only_l}")

        for model in orig_models:
            key: str = model.replace("-", "").upper()
            prod: Optional[Dict[str, Any]] = loc_map.get(key)
            if prod is None:
                continue
            row = table.row_of(model)
            if row is None:
                continue
            exp_specs, exp_feat, exp_app, _exp_chem = orig_row_specs(table, row, zh)
            act_specs: List[Tuple[str, str]] = [
                (norm_label(s.get("label", "")), s.get("value", ""))
                for s in (prod.get("specs") or [])
            ]
            total_cmp += 1
            problems: List[str] = []

            # 规格：按原站列序做位置比对（label 仅作提示，value 为判定依据）
            if len(exp_specs) != len(act_specs):
                problems.append(
                    f"规格条数不符 原站={len(exp_specs)} 本地={len(act_specs)}；"
                    f"原站={[v for _, v in exp_specs]} 本地={[v for _, v in act_specs]}"
                )
            else:
                for (e_lab, e_val), (a_lab, a_val) in zip(exp_specs, act_specs):
                    if norm_value(e_val) != norm_value(a_val):
                        problems.append(
                            f"值不符[原站列{e_lab} / 本地列{a_lab}] "
                            f"原站={e_val!r} 本地={a_val!r}"
                        )
            # 特性 / 应用（原站表列 -> 本地 features / application 字段）
            if exp_feat and not is_blank(exp_feat):
                a_feat = prod.get("features") or prod.get("description") or ""
                if norm_value(a_feat) != norm_value(exp_feat):
                    problems.append(f"特性不符 原站={exp_feat!r} 本地={a_feat!r}")
            if exp_app and not is_blank(exp_app):
                a_app = prod.get("application") or ""
                if norm_value(a_app) != norm_value(exp_app):
                    problems.append(f"应用不符 原站={exp_app!r} 本地={a_app!r}")

            if problems:
                diff_products.append(f"{series}/{prod['name']}")
                print(f"  [DIFF] {prod['name']}")
                for pb in problems:
                    print(f"         - {pb}")

    print(f"\n  已比对 {total_cmp} 款；规格存在差异 {len(diff_products)} 款")
    if row_count_issues:
        print("\n  行数不一致的子系列:")
        for x in row_count_issues:
            print(f"    - {x}")

    # --------------------------------------------------------------- #
    # 三存储一致性
    # --------------------------------------------------------------- #
    print("\n" + "=" * 78)
    print("【7】三存储一致性（products_full.json / products_seed.json / site.db）")
    print("=" * 78)
    seed: List[Dict[str, Any]] = load_json(SEED_JSON)
    db_rows, db_table = load_db()
    print(f"  full={len(local)}  seed={len(seed)}  site.db[{db_table}]={len(db_rows)}")

    n_full: Set[str] = {p["name"] for p in local}
    n_seed: Set[str] = {p["name"] for p in seed}
    n_db: Set[str] = {r.get("name") for r in db_rows}
    print(f"  name 集合: full==seed ? {n_full == n_seed} ; full==db ? {n_full == n_db}")
    if n_full != n_seed:
        print(f"    full-seed: {sorted(n_full - n_seed)}")
        print(f"    seed-full: {sorted(n_seed - n_full)}")
    if n_full != n_db:
        print(f"    full-db: {sorted(n_full - n_db)}")
        print(f"    db-full: {sorted(n_db - n_full)}")

    f_map: Dict[str, Dict[str, Any]] = {p["name"]: p for p in local}
    s_map: Dict[str, Dict[str, Any]] = {p["name"]: p for p in seed}
    d_map: Dict[str, Dict[str, Any]] = {r.get("name"): r for r in db_rows}

    cat_diff: List[str] = []
    sub_diff: List[str] = []
    specs_json_diff: List[str] = []
    drift: List[Tuple[str, str]] = []

    for name in sorted(n_full & n_seed & set(n_db)):
        f, s, d = f_map[name], s_map[name], d_map[name]
        if not (f.get("category") == s.get("category") == d.get("category")):
            cat_diff.append(
                f"{name}: full={f.get('category')} seed={s.get('category')} db={d.get('category')}"
            )
        if not (
            (f.get("sub_series") or "") == (s.get("sub_series") or "")
            == (d.get("sub_series") or "")
        ):
            sub_diff.append(
                f"{name}: full={f.get('sub_series')!r} seed={s.get('sub_series')!r} db={d.get('sub_series')!r}"
            )
        sj_f = f.get("specs_json")
        sj_s = s.get("specs_json")
        sj_d = d.get("specs_json")
        if not (sj_f == sj_s == sj_d):
            specs_json_diff.append(name)
        # specs 列表 vs specs_json 漂移
        if sj_f:
            try:
                parsed = json.loads(sj_f)
            except (TypeError, ValueError):
                parsed = None
            if parsed is not None:
                a = json.dumps(f.get("specs") or [], ensure_ascii=False, sort_keys=True)
                b = json.dumps(parsed, ensure_ascii=False, sort_keys=True)
                if a != b:
                    kinds: List[str] = []
                    txt = json.dumps(parsed, ensure_ascii=False)
                    if "best-effort" in txt or "best_effort" in txt:
                        kinds.append("best-effort残留")
                    if '"pending_verification": true' in txt or '"pending_verification":true' in txt:
                        kinds.append("pending_verification残留")
                    if len(parsed) != len(f.get("specs") or []):
                        kinds.append(
                            f"条数不同({len(parsed)}vs{len(f.get('specs') or [])})"
                        )
                    if not kinds:
                        kinds.append("字段/取值差异")
                    drift.append((name, ",".join(kinds)))

    print(f"\n  category 三方一致? {'是' if not cat_diff else '否'}  ({len(cat_diff)} 处不一致)")
    for x in cat_diff[:20]:
        print(f"    {x}")
    print(f"  sub_series 三方一致? {'是' if not sub_diff else '否'}  ({len(sub_diff)} 处不一致)")
    for x in sub_diff[:20]:
        print(f"    {x}")
    has_sj = any("specs_json" in p for p in local[:1]) or any(
        "specs_json" in r for r in db_rows[:1]
    )
    print(f"  存在 specs_json 字段? {has_sj}")
    print(f"  specs_json 三方一致? {'是' if not specs_json_diff else '否'}  "
          f"({len(specs_json_diff)} 处不一致)")
    for x in specs_json_diff[:20]:
        print(f"    {x}")

    print(f"\n  specs 列表 与 specs_json 字符串 漂移: {len(drift)} 款")
    for name, kind in drift:
        print(f"    - {name}  [{kind}]")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
