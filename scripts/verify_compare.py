#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""独立验证 compare_orig_vs_local.py 的对比结论（QA 交叉复核，不复用其判定逻辑）。

验证目标（工程师 寇豆码 的结论）：
  V1. 本地 120 款产品「全部」在原站有出处，0 款自造
  V2. 原站规格表有、本地未收录的产品「恰好 29 款」
  V3. 命名差异「恰好 4 组」（HM6615/HM6619/HM715/HM716）
  V4. 抽样产品规格数值与原站 chunk 字面量一致（HM128 环氧当量/粘度）

方法学独立性说明（关键）：
  本脚本**不 import** compare_orig_vs_local，采用不同实现路径交叉验证：
    * 缺漏判定：对每个原站型号，用「词边界正则」在 products_full.json
      *全文* 搜索，而非依赖归一化标识集合。这能独立暴露
      「HM60 vs HM600」这类子串误判（naive grep 会误报 HM60 已覆盖）。
    * 出处判定：对每个本地产品，在「bundle + 全部 chunk」拼接语料上
      按 型号码 / 中文名 / 英文名 三通道取证，并记录命中通道。

数据源（全本地，不联网）：
  /tmp/index_bundle.js, /tmp/orig_all/*.js, backend/products_full.json

Author: 严过关 (software-qa-engineer)
"""

from __future__ import annotations

import json
import os
import re
import sys
from collections import OrderedDict, defaultdict
from typing import Any, DefaultDict, Dict, List, Sequence, Set, Tuple

BUNDLE_PATH: str = "/tmp/index_bundle.js"
CHUNK_DIR: str = "/tmp/orig_all"
SCRIPT_DIR: str = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT: str = os.path.dirname(SCRIPT_DIR)
LOCAL_JSON_PATH: str = os.path.join(PROJECT_ROOT, "backend", "products_full.json")

#: 工程师声称的 29 款缺漏（用于精确核对，多一个少一个都算结论不符）
CLAIMED_MISSING: Tuple[str, ...] = (
    "HM104", "HM104E", "HM104R", "HM106", "HM109", "HM127E",
    "HM128E", "HM128R", "HM128S", "HM134", "HM136",
    "HM15", "HM25", "HM35", "HM45", "HM60",
    "HM6614", "HM6618", "HM6620",
    "HM44", "HM51",
    "HM2150S", "HM2155S",
    "HMWA74", "HMWA75",
    "HMWT100", "HMWT64",
    "HM6505",
    "HM6255",
)

#: 工程师声称的 4 组命名差异： 原站型号 -> 本地型号
CLAIMED_RENAMES: Tuple[Tuple[str, str], ...] = (
    ("HM6615", "CAHM6615"),
    ("HM6619", "CAHM6619"),
    ("HM715", "HMWA715"),
    ("HM716", "HMWA716"),
)

#: V1 重点抽查的 4 款本地产品（须在原站有出处）
SPOT_LOCAL: Tuple[str, ...] = ("HM128", "DMP-30", "聚醚胺HM230", "HM501")

MODEL_FIELD_RE = re.compile(
    r'(?:hmModel|type|model|productModel)\s*:\s*"([^"]{1,24})"'
)
MODEL_SHAPE_RE = re.compile(r"[A-Za-z]{1,6}-?\d{2,5}[A-Za-z]{0,3}")


def decode_escapes(text: str) -> str:
    """解码 JS 源码中的 \\uXXXX 转义并合并 UTF-16 代理对。

    Args:
        text: 原始 JS 文本。

    Returns:
        解码后的文本。
    """
    decoded: str = re.sub(
        r"\\u([0-9a-fA-F]{4})", lambda m: chr(int(m.group(1), 16)), text
    )
    try:
        return decoded.encode("utf-16", "surrogatepass").decode("utf-16")
    except UnicodeDecodeError:
        return "".join(
            ch if not (0xD800 <= ord(ch) <= 0xDFFF) else "\ufffd" for ch in decoded
        )


def read_orig_corpus() -> Tuple[str, "OrderedDict[str, str]"]:
    """读取原站语料：入口 bundle + 全部 chunk。

    Returns:
        (bundle 解码文本, chunk 基名 -> 解码文本)
    """
    with open(BUNDLE_PATH, "r", encoding="utf-8", errors="replace") as fh:
        bundle: str = decode_escapes(fh.read())
    chunks: "OrderedDict[str, str]" = OrderedDict()
    for fname in sorted(os.listdir(CHUNK_DIR)):
        if not fname.endswith(".js"):
            continue
        base: str = re.sub(r"-[A-Za-z0-9_-]+\.js$", "", fname)
        with open(os.path.join(CHUNK_DIR, fname), "r", encoding="utf-8",
                  errors="replace") as fh:
            chunks[base] = decode_escapes(fh.read())
    return bundle, chunks


def extract_orig_models(
    chunks: "OrderedDict[str, str]",
) -> "OrderedDict[str, str]":
    """提取原站规格表型号行（型号 -> 所属 chunk）。

    Args:
        chunks: chunk 基名 -> 文本。

    Returns:
        型号 -> chunk 基名，按型号排序。
    """
    found: Dict[str, str] = {}
    for base, content in chunks.items():
        for m in MODEL_FIELD_RE.finditer(content):
            value: str = m.group(1).strip()
            if MODEL_SHAPE_RE.fullmatch(value):
                found.setdefault(value, base)
    return OrderedDict(sorted(found.items()))


def token_present(code: str, text: str) -> int:
    """用「词边界」判断型号码是否作为独立 token 出现在文本中。

    这是与工程师脚本最关键的方法学差异：naive 子串匹配会把
    `HM600` 误判为含有 `HM60`，本函数要求 code 后面不能紧跟数字/字母。

    Args:
        code: 型号码，如 `HM60`。
        text: 待搜索文本。

    Returns:
        出现次数。
    """
    pattern: str = r"(?<![0-9A-Za-z])" + re.escape(code) + r"(?![0-9A-Za-z])"
    return len(re.findall(pattern, text, flags=re.IGNORECASE))


def load_local(path: str) -> List[Dict[str, Any]]:
    """加载本地产品数据。

    Args:
        path: products_full.json 路径。

    Returns:
        产品列表。
    """
    with open(path, "r", encoding="utf-8") as fh:
        data: Any = json.load(fh)
    if isinstance(data, dict):
        for key in ("products", "data", "items", "list"):
            if isinstance(data.get(key), list):
                return data[key]
        return []
    return data if isinstance(data, list) else []


def local_codes(product: Dict[str, Any]) -> Set[str]:
    """提取本地产品的型号码集合（大写，去分隔符）。

    Args:
        product: 本地产品字典。

    Returns:
        型号码集合。
    """
    codes: Set[str] = set()
    for field in ("name", "name_en", "code", "model"):
        val: str = str(product.get(field) or "")
        for m in re.finditer(r"(?<![0-9A-Za-z])([A-Za-z]{1,6}-?\d{2,5}[A-Za-z]{0,3})"
                             r"(?![0-9A-Za-z])", val):
            codes.add(re.sub(r"[-\s]", "", m.group(1)).upper())
    return codes


def main() -> int:
    """执行独立验证。

    Returns:
        0 表示脚本执行成功（不代表结论无异议）。
    """
    print("=" * 78)
    print("QA 独立验证报告 —— 交叉复核 compare_orig_vs_local.py 结论")
    print("=" * 78)

    bundle, chunks = read_orig_corpus()
    orig_corpus: str = bundle + "\n".join(chunks.values())
    orig_models: "OrderedDict[str, str]" = extract_orig_models(chunks)
    local: List[Dict[str, Any]] = load_local(LOCAL_JSON_PATH)

    with open(LOCAL_JSON_PATH, "r", encoding="utf-8") as fh:
        local_raw: str = fh.read()

    print(f"\n原站 chunk {len(chunks)} 个 / 规格表型号行 {len(orig_models)} 个")
    print(f"本地产品 {len(local)} 款 / 规格 "
          f"{sum(len(p.get('specs') or []) for p in local)} 条")

    # ------------------------------------------------------------------ #
    # V2 独立复核「29 款缺漏」
    # ------------------------------------------------------------------ #
    print("\n" + "-" * 78)
    print("V2  独立复核『原站有、本地无』的缺漏清单")
    print("-" * 78)

    all_local_codes: Set[str] = set()
    for prod in local:
        all_local_codes |= local_codes(prod)

    my_missing: List[Tuple[str, str]] = []
    for model, chunk_base in orig_models.items():
        norm: str = re.sub(r"[-\s]", "", model).upper()
        if norm in all_local_codes:
            continue
        # 命名差异豁免：数字后缀相同且字母前缀互为前/后缀
        mm = re.fullmatch(r"([A-Z]{1,6})(\d{2,5}[A-Z]{0,3})", norm)
        renamed: bool = False
        if mm:
            for lc in all_local_codes:
                lm = re.fullmatch(r"([A-Z]{1,6})(\d{2,5}[A-Z]{0,3})", lc)
                if lm and lm.group(2) == mm.group(2):
                    pa, pb = mm.group(1), lm.group(1)
                    if (pa.startswith(pb) or pb.startswith(pa)
                            or pa.endswith(pb) or pb.endswith(pa)):
                        renamed = True
                        break
        if not renamed:
            my_missing.append((model, chunk_base))

    my_missing_set: Set[str] = {m for m, _ in my_missing}
    claimed_set: Set[str] = set(CLAIMED_MISSING)

    print(f"QA 独立算得缺漏: {len(my_missing)} 款")
    print(f"工程师声称缺漏 : {len(claimed_set)} 款")
    only_qa: Set[str] = my_missing_set - claimed_set
    only_eng: Set[str] = claimed_set - my_missing_set
    print(f"  仅 QA 认为缺漏（工程师漏报）: {sorted(only_qa) or '无'}")
    print(f"  仅工程师认为缺漏（疑误报）  : {sorted(only_eng) or '无'}")
    v2_ok: bool = not only_qa and not only_eng
    print(f"  → V2 {'✅ 清单完全吻合' if v2_ok else '❌ 清单不符'}")

    print("\n  逐款取证（原站有出处 且 本地词边界 0 命中 才算真缺漏）:")
    v2_evidence_ok: bool = True
    for model in sorted(claimed_set):
        chunk_base: str = orig_models.get(model, "")
        in_orig: bool = bool(chunk_base)
        local_hits: int = token_present(model, local_raw)
        ok: bool = in_orig and local_hits == 0
        v2_evidence_ok = v2_ok and (v2_evidence_ok and ok)
        flag: str = "✅" if ok else "❌"
        print(f"    {flag} {model:<9} 原站={chunk_base or '未命中':<22} "
              f"本地词边界命中={local_hits}")

    # 子串陷阱专项说明
    print("\n  [子串陷阱专项] naive 子串匹配 vs 词边界匹配 差异:")
    for model in ("HM60", "HM44", "HM51", "HM15", "HM25"):
        naive: int = local_raw.upper().count(model)
        strict: int = token_present(model, local_raw)
        note: str = "  ← naive 会误判为已覆盖" if naive and not strict else ""
        print(f"    {model:<8} naive子串={naive:<3} 词边界={strict}{note}")

    # ------------------------------------------------------------------ #
    # V3 复核 4 组命名差异
    # ------------------------------------------------------------------ #
    print("\n" + "-" * 78)
    print("V3  复核『命名差异』4 组")
    print("-" * 78)
    v3_ok: bool = True
    for orig_code, local_code in CLAIMED_RENAMES:
        in_orig: bool = orig_code in orig_models
        in_local: bool = local_code in all_local_codes
        orig_bare_local: int = token_present(orig_code, local_raw)
        ok = in_orig and in_local
        v3_ok = v3_ok and ok
        print(f"  {'✅' if ok else '❌'} 原站 {orig_code:<8}"
              f"[{orig_models.get(orig_code, '-'):<20}] "
              f"←→ 本地 {local_code:<10} 存在={in_local} "
              f"(本地裸 {orig_code} 命中={orig_bare_local})")

    # ------------------------------------------------------------------ #
    # V1 复核「本地 120 款均有原站出处」
    # ------------------------------------------------------------------ #
    print("\n" + "-" * 78)
    print("V1  复核『本地产品全部在原站有出处』")
    print("-" * 78)
    no_source: List[Dict[str, Any]] = []
    channel: DefaultDict[str, int] = defaultdict(int)
    spot_detail: List[str] = []

    for prod in local:
        name: str = str(prod.get("name") or "").strip()
        name_en: str = str(prod.get("name_en") or "").strip()
        how: str = ""
        for code in sorted(local_codes(prod)):
            if token_present(code, orig_corpus):
                how = f"型号码 {code}"
                break
        if not how and len(name) >= 2 and name in orig_corpus:
            how = "中文名全串"
        if not how and len(name_en) >= 4 and name_en in orig_corpus:
            how = "英文名全串"
        if not how:
            # 中文名去掉型号后再试（如「聚醚胺HM230」->「聚醚胺」）
            stem: str = re.sub(r"[A-Za-z]{1,6}-?\d{2,5}[A-Za-z]{0,3}", "", name).strip()
            if len(stem) >= 2 and stem in orig_corpus:
                how = f"中文名主干「{stem}」"
        if how:
            channel[how.split()[0]] += 1
        else:
            no_source.append(prod)
        if any(s in name for s in SPOT_LOCAL) or name in SPOT_LOCAL:
            spot_detail.append(f"    {'✅' if how else '❌'} {name:<20} → {how or '无出处'}")

    print(f"  本地 {len(local)} 款中，有原站出处 {len(local) - len(no_source)} 款，"
          f"无出处 {len(no_source)} 款")
    print(f"  取证通道分布: {dict(channel)}")
    v1_ok: bool = not no_source
    if no_source:
        for prod in no_source:
            print(f"    ❌ 无出处: {prod.get('name')} [{prod.get('category')}]")
    print(f"  → V1 {'✅ 无自造产品' if v1_ok else '❌ 存在疑似自造产品'}")
    print("\n  重点抽查 4 款:")
    for line in spot_detail:
        print(line)

    # ------------------------------------------------------------------ #
    # V4 抽样规格数值核对（HM128）
    # ------------------------------------------------------------------ #
    print("\n" + "-" * 78)
    print("V4  抽样规格数值核对：HM128 环氧当量 / 粘度")
    print("-" * 78)
    hm128: Dict[str, Any] = {}
    for prod in local:
        if re.search(r"(?<![0-9A-Za-z])HM-?128(?![0-9A-Za-z])",
                     str(prod.get("name") or ""), re.IGNORECASE):
            hm128 = prod
            break

    v4_ok: bool = True
    if not hm128:
        print("  ❌ 本地未找到 HM128")
        v4_ok = False
    else:
        # 关键：HM128 的权威规格在其**专属页 chunk** `hm128-*.js`，
        # 而非 hmEpoxyResin 汇总表（后者装的是 HM128E/R/S 三个变体）。
        # 因此必须按「专属页同行字面量」取证，不能用全局数值池（会假阳性）。
        page: str = chunks.get("hm128", "")
        rows = re.findall(
            r'\{item:e\("generalPurposeEpoxyResin\.([A-Za-z]+)"\),'
            r'unit:"([^"]*)",'
            r'specification:(?:e\("generalPurposeEpoxyResin\.([A-Za-z]+)"\)|"([^"]*)")\}',
            page,
        )
        orig_rows: List[Tuple[str, str, str]] = [
            (item, unit, key or lit) for item, unit, key, lit in rows
        ]
        print(f"  本地 HM128: {hm128.get('name')} [{hm128.get('category')}] "
              f"规格 {len(hm128.get('specs') or [])} 条")
        print(f"  原站专属页 hm128-*.js 规格行 {len(orig_rows)} 条（权威来源）")
        if not orig_rows:
            print("  ❌ 未能解析原站 HM128 专属页规格表")
            v4_ok = False

        #: 原站英文值 -> 本地中文值 的等价映射（i18n key 与中文对照）
        equiv: Dict[str, str] = {"Colorlessviscousliquid": "无色粘稠液体"}
        hit_cnt: int = 0
        specs: List[Dict[str, Any]] = list(hm128.get("specs") or [])
        for idx, spec in enumerate(specs):
            label: str = str(spec.get("label") or "")
            value: str = str(spec.get("value") or "")
            if idx >= len(orig_rows):
                print(f"    ❌ {label:<8} = {value:<16} → 原站无对应行")
                v4_ok = False
                continue
            o_item, o_unit, o_val = orig_rows[idx]
            same: bool = (
                value.replace(" ", "").lower() == o_val.replace(" ", "").lower()
                or equiv.get(o_val) == value
            )
            hit_cnt += same
            if not same:
                v4_ok = False
            print(f"    {'✅' if same else '❌'} {label:<8} 本地={value:<14} "
                  f"| 原站 {o_item}({o_unit})={o_val}")
        print(f"    → HM128 规格同行字面量一致 {hit_cnt}/{len(specs)} 项")

    # ------------------------------------------------------------------ #
    # 汇总
    # ------------------------------------------------------------------ #
    print("\n" + "=" * 78)
    print("验证汇总")
    print("=" * 78)
    results: Sequence[Tuple[str, bool]] = (
        ("V1 本地 120 款全部有原站出处、0 自造", v1_ok),
        ("V2 缺漏清单 29 款完全吻合", v2_ok),
        ("V2b 29 款逐款取证成立", v2_evidence_ok),
        ("V3 命名差异 4 组成立", v3_ok),
        ("V4 HM128 规格数值命中原站", v4_ok),
    )
    for title, ok in results:
        print(f"  {'✅ PASS' if ok else '❌ FAIL'}  {title}")
    all_ok: bool = all(ok for _, ok in results)
    print()
    print("★ QA 结论: " + (
        "工程师对比结论【全部复核通过】，路由判定 = NoOne"
        if all_ok else
        "存在复核不通过项，需回退工程师核实"
    ))
    print("=" * 78)
    return 0


if __name__ == "__main__":
    sys.exit(main())
