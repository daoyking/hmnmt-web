#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""审计盲区补验：核对 `qa_spec_audit.py` 覆盖不到的「详情页型」产品。

背景
----
`qa_spec_audit.py` 的 `SERIES_TO_TABLE` 只覆盖 14 个「列表型」子系列（共 123 款），
剩余 33 款是「详情页型」——原站用 `HmDescriptions` / `el-descriptions` 渲染
label/content 键值对，而不是规格表。这部分**没有任何自动化闸门在看**，
是第 2 轮返工后残留错误最可能的藏身处。

本脚本做三件事：
  1. 从 `useBaseData` 的路由树解析「页面标题 -> chunk 路径」映射；
  2. 解析详情页 chunk 中**真正被模板渲染**的 descriptions 项（label, content），
     并显式区分「已渲染」与「死代码」（定义了但未绑定到模板的计算属性）；
  3. 与本地 `specs` + `cas` / `molecular_formula` 字段逐项比对，输出差异。

只读脚本：不写任何数据文件。

Author: 寇豆码 (software-engineer)
"""

from __future__ import annotations

import glob
import json
import os
import re
import sys
from collections import OrderedDict
from typing import Any, Dict, List, Optional, Set, Tuple

SCRIPT_DIR: str = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT: str = os.path.dirname(SCRIPT_DIR)
sys.path.insert(0, SCRIPT_DIR)

import orig_tables as ot  # noqa: E402
import qa_spec_audit as qsa  # noqa: E402

FULL_JSON: str = os.path.join(PROJECT_ROOT, "backend", "products_full.json")

#: 本地产品名 -> 原站路由 path（无法由名字机械推导的走这张表）
NAME_TO_PATH: Dict[str, str] = {
    "苯甲醇": "benzylAlcohol",
    "十二烷基酚": "dodecylphenol",
    "DMP-30": "dmp30",
    "苄基二甲胺": "benzyldimethylamine",
    "HM126": "hm126",
    "HM901-75": "hm90175",
    "4,4'-二氨基二环己基甲烷(HMDA)": "hmda",
    "异佛尔酮二胺(IPDA)": "ipda",
    "间苯二甲胺(MXDA)": "mxda",
    "己二胺(1,6-己二胺)": "hexamethylenediamine",
    "戊二胺(1,5-戊二胺)": "pentamethylenediamine",
}

#: 溶液型两款直接复用 hmEpoxyResin 的第 2 张表
SOLUTION_MODELS: Set[str] = {"HM126-90", "HM901-60"}

#: 词典中未翻译时回退为 key 本身，用它识别「取值失败」
KEY_LIKE_RE = re.compile(r"^[A-Za-z][A-Za-z0-9_]{4,}$")


# --------------------------------------------------------------------------- #
# 详情页解析
# --------------------------------------------------------------------------- #
def _resolve_expr(expr: str, zh: Dict[str, Dict[str, str]]) -> str:
    """把 `e("ns.Key")` / `"字面量"` / `` `模板` `` 求值成文本。

    Args:
        expr: JS 表达式片段。
        zh: 中文 i18n 词典。

    Returns:
        求值后的文本；无法识别时返回原样去引号的结果。
    """
    text: str = expr.strip()
    m = re.fullmatch(r'\w+\(\s*"([A-Za-z0-9_]+\.[A-Za-z0-9_]+)"\s*\)', text)
    if m:
        return ot.t(zh, m.group(1))
    m = re.fullmatch(r'"((?:[^"\\]|\\.)*)"', text)
    if m:
        return ot.unescape_js(m.group(1))
    m = re.fullmatch(r"`([^`]*)`", text)
    if m:
        inner: str = m.group(1)
        return re.sub(
            r'\$\{[^}]*?\(\s*"([A-Za-z0-9_]+\.[A-Za-z0-9_]+)"\s*\)[^}]*?\}',
            lambda mm: ot.t(zh, mm.group(1)),
            inner,
        )
    return text.strip('"').strip("`")


def parse_descriptions_blocks(
    text: str, zh: Dict[str, Dict[str, str]]
) -> List[Tuple[str, List[Tuple[str, str]]]]:
    """解析 chunk 中所有 `{label:..,content:..}` 数组（HmDescriptions 数据源）。

    Args:
        text: 已解码的 chunk 全文。
        zh: 中文 i18n 词典。

    Returns:
        [(变量名, [(label, content), ...]), ...]；变量名用于判断是否被模板引用。
    """
    blocks: List[Tuple[str, List[Tuple[str, str]]]] = []
    for m in re.finditer(r"(?:const\s+)?(\w+)\s*=\s*\w+\(\s*\(\s*\)\s*=>\s*\[", text):
        var: str = m.group(1)
        start: int = text.find("[", m.end() - 1)
        end: int = ot.match_pair(text, start, "[", "]")
        if end < 0:
            continue
        body: str = text[start : end + 1]
        if "label:" not in body or "content:" not in body:
            continue
        items: List[Tuple[str, str]] = []
        idx: int = 0
        while True:
            os_ = body.find("{", idx)
            if os_ < 0:
                break
            oe = ot.match_pair(body, os_, "{", "}")
            if oe < 0:
                break
            obj: str = body[os_ : oe + 1]
            idx = oe + 1
            ml = re.search(r"label\s*:\s*", obj)
            mc = re.search(r"content\s*:\s*", obj)
            if not ml or not mc:
                continue
            lab_expr: str = obj[ml.end() : mc.start()].rstrip().rstrip(",")
            con_expr: str = obj[mc.end() :].rstrip().rstrip("}").rstrip().rstrip(",")
            items.append((_resolve_expr(lab_expr, zh), _resolve_expr(con_expr, zh)))
        if items:
            blocks.append((var, items))
    return blocks


def parse_el_descriptions_items(
    text: str, zh: Dict[str, Dict[str, str]]
) -> List[Tuple[str, str]]:
    """解析 `el-descriptions-item` 形式的 label/值（模板内直接书写）。

    Args:
        text: 已解码的 chunk 全文。
        zh: 中文 i18n 词典。

    Returns:
        [(label, value), ...]，按出现顺序。
    """
    out: List[Tuple[str, str]] = []
    pattern = re.compile(
        r'\{\s*label\s*:\s*\w+\(\s*\w+\s*\)\s*\(\s*"([A-Za-z0-9_]+\.[A-Za-z0-9_]+)"\s*\)\s*\}'
        r"\s*,\s*\{\s*default\s*:\s*\w+\(\s*\(\s*\)\s*=>\s*\["
    )
    for m in pattern.finditer(text):
        label: str = ot.t(zh, m.group(1))
        arr_start: int = text.find("[", m.end() - 1)
        arr_end: int = ot.match_pair(text, arr_start, "[", "]")
        if arr_end < 0:
            continue
        inner: str = text[arr_start + 1 : arr_end]
        mv = re.search(r'\w+\(\s*"([A-Za-z0-9_]+\.[A-Za-z0-9_]+)"\s*\)', inner)
        if mv:
            value: str = ot.t(zh, mv.group(1))
        else:
            mv2 = re.search(r'"((?:[^"\\]|\\.)*)"', inner)
            value = ot.unescape_js(mv2.group(1)) if mv2 else ""
        out.append((label, value))
    return out


def rendered_vars(text: str) -> Set[str]:
    """找出模板 return 段里真正被引用的变量名（`xxx.value`）。

    Args:
        text: 已解码的 chunk 全文。

    Returns:
        被引用的变量名集合。
    """
    tail_start: int = text.rfind("return(")
    if tail_start < 0:
        tail_start = text.rfind("return (")
    tail: str = text[tail_start:] if tail_start >= 0 else text
    return set(re.findall(r"\b(\w+)\.value\b", tail))


def find_chunk(path_slug: str) -> Optional[str]:
    """按路由 slug 找到对应 chunk 文件。

    Args:
        path_slug: 路由 path，如 `hm901`。

    Returns:
        chunk 绝对路径；找不到返回 None。
    """
    for fp in sorted(glob.glob(os.path.join(ot.CHUNK_DIR, "*.js"))):
        base: str = os.path.basename(fp)
        stem: str = base.rsplit("-", 1)[0]
        if stem.lower() == path_slug.lower():
            return fp
    return None


def slugify(name: str) -> str:
    """把本地产品名机械转换为原站路由 slug。

    Args:
        name: 本地产品名，如 `HM-207` / `聚醚胺HM230`。

    Returns:
        推测的 slug（小写、去分隔符）。
    """
    text: str = name.strip()
    text = re.sub(r"^聚醚胺", "hm", text) if text.startswith("聚醚胺") else text
    text = text.replace("-", "").replace(" ", "").replace("_", "")
    return text.lower()


# --------------------------------------------------------------------------- #
# 主流程
# --------------------------------------------------------------------------- #
def main() -> int:
    """执行盲区补验。

    Returns:
        进程退出码：0 通过 / 1 存在需要修复的差异。
    """
    bundle: str = ot.load_decoded_bundle()
    zh, _en = ot.build_i18n(bundle)

    with open(FULL_JSON, "r", encoding="utf-8") as fh:
        local: List[Dict[str, Any]] = json.load(fh)

    covered: Set[str] = set(qsa.SERIES_TO_TABLE.keys())
    gap: List[Dict[str, Any]] = [
        p for p in local if (p.get("sub_series") or "") not in covered
    ]

    print("=" * 78)
    print("QA 闸门盲区补验（详情页型产品）")
    print("=" * 78)
    print(f"本地总数={len(local)}  闸门已覆盖子系列={len(covered)} 个"
          f"  盲区产品={len(gap)} 款\n")

    issues: List[str] = []
    unmapped: List[str] = []

    # 溶液型两款：直接用 hmEpoxyResin 第 2 张表核对
    sol_content: str = ot.load_chunk_content("hmEpoxyResin")
    sol_table: ot.Table = ot.parse_chunk_tables("hmEpoxyResin", sol_content)[1]

    for prod in gap:
        name: str = prod.get("name", "")
        local_specs: List[Tuple[str, str]] = [
            (qsa.norm_label(s.get("label", "")), str(s.get("value", "")))
            for s in (prod.get("specs") or [])
        ]

        # ---- 溶液型 ---------------------------------------------------- #
        if name in SOLUTION_MODELS:
            row = sol_table.row_of(name)
            exp, _f, exp_app, _c = qsa.orig_row_specs(sol_table, row, zh)
            print(f"--- {name}  [溶液型表 hmEpoxyResin#t1] ---")
            ok: bool = len(exp) == len(local_specs) and all(
                qsa.norm_value(e[1]) == qsa.norm_value(a[1])
                for e, a in zip(exp, local_specs)
            )
            print(f"    原站={[v for _, v in exp]}")
            print(f"    本地={[v for _, v in local_specs]}")
            app_ok: bool = qsa.norm_value(prod.get("application") or "") == \
                qsa.norm_value(exp_app)
            print(f"    规格一致={ok}  应用一致={app_ok}"
                  f"（原站应用={exp_app!r}）")
            if not ok:
                issues.append(f"{name}: 规格不符 原站={exp} 本地={local_specs}")
            if not app_ok:
                issues.append(
                    f"{name}: 应用不符 原站={exp_app!r} 本地={prod.get('application')!r}"
                )
            print()
            continue

        # ---- 详情页型 -------------------------------------------------- #
        slug: str = NAME_TO_PATH.get(name) or slugify(name)
        chunk_path: Optional[str] = find_chunk(slug)
        if chunk_path is None:
            unmapped.append(f"{name} (slug={slug})")
            continue

        text: str = ot.decode_unicode_escapes(
            open(chunk_path, encoding="utf-8", errors="replace").read()
        )
        used: Set[str] = rendered_vars(text)
        blocks = parse_descriptions_blocks(text, zh)
        el_items = parse_el_descriptions_items(text, zh)

        live: List[Tuple[str, str]] = []
        dead: List[Tuple[str, str]] = []
        for var, items in blocks:
            (live if var in used else dead).extend(items)
        live.extend(el_items)

        # 本地把 CAS 号 / 分子式 存成独立字段，比对时并入
        field_pairs: List[Tuple[str, str]] = []
        if prod.get("cas"):
            field_pairs.append(("CAS 号", str(prod["cas"])))
        if prod.get("molecular_formula"):
            field_pairs.append(("分子式", str(prod["molecular_formula"])))
        actual: List[Tuple[str, str]] = field_pairs + [
            (s.get("label", ""), str(s.get("value", "")))
            for s in (prod.get("specs") or [])
        ]

        exp_map: "OrderedDict[str, str]" = OrderedDict()
        for lab, val in live:
            if lab and val and lab not in exp_map:
                exp_map[qsa.norm_label(lab)] = val
        act_map: Dict[str, str] = {qsa.norm_label(l): v for l, v in actual}

        missing: List[str] = [
            f"{lab}={val!r}" for lab, val in exp_map.items() if lab not in act_map
        ]
        wrong: List[str] = [
            f"{lab}: 原站={val!r} 本地={act_map[lab]!r}"
            for lab, val in exp_map.items()
            if lab in act_map and qsa.norm_value(val) != qsa.norm_value(act_map[lab])
        ]
        extra: List[str] = [
            f"{lab}={val!r}" for lab, val in act_map.items() if lab not in exp_map
        ]
        untranslated: List[str] = [
            f"{lab}={val!r}" for lab, val in exp_map.items()
            if KEY_LIKE_RE.match(str(val))
        ]

        status: str = "OK" if not (missing or wrong) else "DIFF"
        print(f"--- {name}  [{os.path.basename(chunk_path)}]  {status} ---")
        print(f"    原站渲染项={len(exp_map)}  本地(specs+cas+分子式)={len(act_map)}"
              f"  死代码项={len(dead)}")
        if missing:
            print(f"    !! 本地缺失 {len(missing)}: {missing}")
            issues.append(f"{name}: 缺失 {missing}")
        if wrong:
            print(f"    !! 取值不符 {len(wrong)}: {wrong}")
            issues.append(f"{name}: 取值不符 {wrong}")
        if extra:
            print(f"    ~  本地多出 {len(extra)}（原站未渲染）: {extra}")
        if untranslated:
            print(f"    ~  原站自身未翻译 key: {untranslated}")
        if dead:
            print(f"    ~  原站死代码（定义未渲染，不应复刻）: "
                  f"{[l for l, _ in dead][:10]}")
        print()

    print("=" * 78)
    if unmapped:
        print(f"未能定位原站页面的产品 {len(unmapped)} 款（需人工确认）:")
        for x in unmapped:
            print(f"  - {x}")
        print()
    print(f"盲区差异合计: {len(issues)} 项")
    for x in issues:
        print(f"  - {x}")
    print("=" * 78)
    print(f"IS_PASS: {'YES' if not issues else 'NO'}")
    return 0 if not issues else 1


if __name__ == "__main__":
    raise SystemExit(main())
