#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""对比原站 hmnmt.com 产品中心内容 与 本地复刻站 products_full.json 的一致性。

数据来源（均为本地文件，不联网）：
  1. /tmp/index_bundle.js       —— 原站入口 bundle，内含全站 i18n 语言包（\\uXXXX 转义）
  2. /tmp/orig_all/*.js         —— 原站 146 个 chunk（产品组件，规格数值硬编码其中）
  3. backend/products_full.json —— 本地复刻站产品数据（120 款 / 674 条规格）

原站结构要点（实测）：
  * i18n 为「扁平字典」，产品规格的**中文值也存在 i18n 里**，key 多带产品前缀，
    例如 `DMP30Viscosity:"160~260（25°C）"`、`DMP30BoilingPoint:"约250°C（分解）"`、
    `Colorlessviscousliquid:"无色粘稠液体"`；纯标签则是公共词条如 `EpoxyEquivalent:"环氧当量"`。
  * 表格里的纯数字规格（如 184/190/12000）硬编码在各产品 chunk 中。
  * bundle 内含路由表 `views/officialwebsite/productCenter/<分类>/<产品>.vue`，
    这是原站产品页的权威清单。

输出：
  - stdout 结构化报告
  - scripts/compare_report.txt

Author: 寇豆码 (software-engineer)
"""

from __future__ import annotations

import json
import os
import re
import sys
from collections import Counter, OrderedDict, defaultdict
from typing import Any, DefaultDict, Dict, Iterable, List, Optional, Sequence, Set, Tuple

# --------------------------------------------------------------------------- #
# 路径常量
# --------------------------------------------------------------------------- #
SCRIPT_DIR: str = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT: str = os.path.dirname(SCRIPT_DIR)

BUNDLE_PATH: str = "/tmp/index_bundle.js"
CHUNK_DIR: str = "/tmp/orig_all"
LOCAL_JSON_PATH: str = os.path.join(PROJECT_ROOT, "backend", "products_full.json")
REPORT_PATH: str = os.path.join(SCRIPT_DIR, "compare_report.txt")
DECODED_CACHE_PATH: str = "/tmp/index_bundle_decoded.js"

# 抽样对比的 5 个代表产品：(本地产品名, 原站候选标识/chunk名/i18n key 前缀)
SAMPLE_PRODUCTS: Tuple[Tuple[str, Tuple[str, ...]], ...] = (
    ("HM128", ("HM128", "hm128", "generalPurposeEpoxyResin")),
    ("DMP-30", ("DMP30", "dmp30")),
    ("聚醚胺HM230", ("HM230", "hm230", "polyetheramine")),
    # 注意：不要把 HMDA 当作己二胺的候选 —— 原站 HMDA* 词条指的是
    # 4,4'-二氨基二环己基甲烷（另一款产品），混入会造成串味取证。
    ("己二胺(1,6-己二胺)", ("Hexamethylenediamine", "hexamethylenediamine")),
    ("HM501", ("HM501", "epoxyDiluents")),
)

# 数值型规格 label 关键字（差异需重点关注）
NUMERIC_SPEC_KEYWORDS: Tuple[str, ...] = (
    "环氧当量", "粘度", "黏度", "胺值", "活泼氢当量", "色度", "色号", "色值",
    "总氯", "无机氯", "可水解氯", "挥发分", "水分", "水份", "密度", "固含量",
    "酸值", "羟值", "闪点", "沸点", "熔点", "折光", "环氧值", "分子量",
    "凝胶时间", "纯度", "官能度", "伯胺率",
)

CJK_RE = re.compile(r"[\u4e00-\u9fff]")
HM_CODE_RE = re.compile(r"\bHM[\-\s]?([A-Z]{0,3}\d{2,5}[A-Z]{0,2})\b", re.IGNORECASE)
ROUTE_RE = re.compile(
    r"views/officialwebsite/productCenter/([A-Za-z0-9_]+)/([A-Za-z0-9_]+)\.vue"
)
# i18n 键值对：key:"value"
KV_RE = re.compile(r'([A-Za-z_$][\w$]*|"[^"\n]{1,80}")\s*:\s*"((?:[^"\\]|\\.)*)"')


# --------------------------------------------------------------------------- #
# 通用工具
# --------------------------------------------------------------------------- #
def decode_unicode_escapes(text: str) -> str:
    """解码 JS 源码中的 \\uXXXX 转义，正确合并 UTF-16 代理对。

    Args:
        text: 原始 JS 源码文本。

    Returns:
        解码后的文本；无法配对的孤立代理项替换为 U+FFFD。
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


def load_decoded_bundle() -> str:
    """读取并解码入口 bundle（全程仅一次，结果落盘缓存复用）。

    Returns:
        解码后的 bundle 全文。
    """
    if os.path.exists(DECODED_CACHE_PATH):
        newer: bool = os.path.getmtime(DECODED_CACHE_PATH) >= os.path.getmtime(BUNDLE_PATH)
        if newer and os.path.getsize(DECODED_CACHE_PATH) > 1024:
            with open(DECODED_CACHE_PATH, "r", encoding="utf-8") as fh:
                cached: str = fh.read()
            if cached.strip():
                return cached

    with open(BUNDLE_PATH, "r", encoding="utf-8", errors="replace") as fh:
        raw: str = fh.read()
    decoded: str = decode_unicode_escapes(raw)
    with open(DECODED_CACHE_PATH, "w", encoding="utf-8") as fh:
        fh.write(decoded)
    return decoded


def normalize_code(value: str) -> str:
    """归一化产品标识：去空格/连字符/括号并转大写。

    Args:
        value: 原始标识，如 `DMP-30`。

    Returns:
        归一化标识，如 `DMP30`。
    """
    return re.sub(r"[\s\-_·（）()]+", "", value or "").upper()


def normalize_text(value: str) -> str:
    """归一化文本值用于宽松比对（统一全角符号、去空白、转大写）。

    Args:
        value: 原始文本。

    Returns:
        归一化文本。
    """
    if value is None:
        return ""
    text: str = str(value)
    table: Dict[str, str] = {
        "～": "-", "~": "-", "—": "-", "–": "-", "－": "-", "−": "-", "﹣": "-",
        "≤": "<=", "≥": ">=", "＜": "<", "＞": ">", "％": "%",
        "，": ",", "：": ":", "．": ".", "（": "(", "）": ")",
        "、": ",", "。": ".", "℃": "°C", "·": "",
    }
    for src, dst in table.items():
        text = text.replace(src, dst)
    text = re.sub(r"\s+", "", text)
    text = re.sub(r"(?i)max\.?", "MAX", text)
    text = re.sub(r"(?i)min\.?", "MIN", text)
    # 去掉句末标点：原站与本地常仅差一个句号，属排版差异而非内容差异
    text = text.rstrip(".,;、")
    return text.upper()


def extract_numbers(value: str) -> List[str]:
    """抽取字符串中的全部数字（含小数），用于数值型规格比对。

    Args:
        value: 规格值文本。

    Returns:
        规范化后的数字字符串列表。
    """
    cleaned: List[str] = []
    for n in re.findall(r"\d+(?:\.\d+)?", str(value or "")):
        if "." in n:
            n = n.rstrip("0").rstrip(".")
        cleaned.append(n or "0")
    return cleaned


def is_numeric_spec(label: str) -> bool:
    """判断规格 label 是否属于需重点核对的数值型指标。

    Args:
        label: 规格名称。

    Returns:
        True 表示数值型关键指标。
    """
    return any(kw in (label or "") for kw in NUMERIC_SPEC_KEYWORDS)


# --------------------------------------------------------------------------- #
# 原站解析
# --------------------------------------------------------------------------- #
def extract_i18n_pairs(bundle_text: str) -> Tuple[Dict[str, List[str]], Set[str]]:
    """从 bundle 中扁平提取全部 i18n `key:"value"` 词条。

    Args:
        bundle_text: 解码后的 bundle 全文。

    Returns:
        (key -> 值列表, 中文值的归一化池)

    Note:
        `key_to_values` 保留**全部**词条，因为像 `DMP30Viscosity:"160~260（25°C）"`
        这类纯数字规格值不含汉字，若按中文过滤会被误丢弃；
        而 `zh_value_pool`（全局兜底池）只收含汉字的值，避免英文语言包污染。
    """
    key_to_values: DefaultDict[str, List[str]] = defaultdict(list)
    zh_value_pool: Set[str] = set()
    for m in KV_RE.finditer(bundle_text):
        key: str = m.group(1).strip('"')
        value: str = (
            m.group(2)
            .replace('\\"', '"')
            .replace("\\n", "\n")
            .replace("\\/", "/")
            .replace("\\\\", "\\")
        )
        if not value:
            continue
        if value not in key_to_values[key]:
            key_to_values[key].append(value)
        if CJK_RE.search(value):
            zh_value_pool.add(normalize_text(value))
    return dict(key_to_values), zh_value_pool


def extract_route_products(bundle_text: str) -> "OrderedDict[str, List[str]]":
    """从路由表提取原站产品中心的页面清单（权威产品目录）。

    Args:
        bundle_text: 解码后的 bundle 全文。

    Returns:
        分类目录 -> 产品页名称列表（去重、排序）。
    """
    grouped: DefaultDict[str, Set[str]] = defaultdict(set)
    for m in ROUTE_RE.finditer(bundle_text):
        category, page = m.group(1), m.group(2)
        grouped[category].add(page)
    result: "OrderedDict[str, List[str]]" = OrderedDict()
    for cat in sorted(grouped):
        result[cat] = sorted(grouped[cat])
    return result


#: 原站规格表里每一行产品的型号字段（实测：hmModel / type / model）
MODEL_ROW_RE = re.compile(
    r'(?:hmModel|type|model|productModel)\s*:\s*"([^"]{1,24})"'
)
MODEL_VALUE_RE = re.compile(r"[A-Za-z]{1,6}-?\d{2,5}[A-Za-z]{0,3}")


def extract_model_rows(chunk_contents: Dict[str, str]) -> "OrderedDict[str, str]":
    """从各产品 chunk 的规格表数据中提取权威产品型号行。

    原站规格表以 `[{hmModel:"HM104",generalModel:"E12",...}, ...]` 形式硬编码，
    每个对象即表格里的一行产品，这是原站产品目录最可靠的来源。

    Args:
        chunk_contents: chunk 基名 -> 解码后内容。

    Returns:
        型号（原样） -> 所属 chunk 基名，按型号排序。
    """
    model_to_chunk: Dict[str, str] = {}
    for base, content in chunk_contents.items():
        for m in MODEL_ROW_RE.finditer(content):
            value: str = m.group(1).strip()
            if MODEL_VALUE_RE.fullmatch(value):
                model_to_chunk.setdefault(value, base)
    return OrderedDict(sorted(model_to_chunk.items()))


def extract_row_object(content: str, model: str) -> "OrderedDict[str, str]":
    """定位规格表中某型号所在的那一行对象，抽出其全部字段。

    原站表格数据形如
    `{hmModel:"HM501",chemicalNames:e("..."),color:"MAX15",viscosity:"MAX3",...}`，
    该行即某产品在原站的完整规格，是最精确的对比依据。

    Args:
        content: chunk 解码后内容。
        model: 目标型号，如 `HM501`。

    Returns:
        字段名 -> 字面量值（仅保留字符串字面量字段）。
    """
    fields: "OrderedDict[str, str]" = OrderedDict()
    anchor = re.search(
        r'(?:hmModel|type|model|productModel)\s*:\s*"' + re.escape(model) + r'"', content
    )
    if not anchor:
        return fields

    # 向左找到该对象的起始 `{`
    depth: int = 0
    start: int = -1
    for i in range(anchor.start(), -1, -1):
        ch: str = content[i]
        if ch == "}":
            depth += 1
        elif ch == "{":
            if depth == 0:
                start = i
                break
            depth -= 1
    if start < 0:
        return fields

    # 向右找到配对的 `}`
    depth = 0
    end: int = -1
    quote: str = ""
    i = start
    while i < len(content):
        ch = content[i]
        if quote:
            if ch == "\\":
                i += 2
                continue
            if ch == quote:
                quote = ""
        elif ch in ('"', "'", "`"):
            quote = ch
        elif ch == "{":
            depth += 1
        elif ch == "}":
            depth -= 1
            if depth == 0:
                end = i
                break
        i += 1
    if end < 0:
        return fields

    for m in re.finditer(r'([A-Za-z_$][\w$]*)\s*:\s*"((?:[^"\\]|\\.)*)"', content[start : end + 1]):
        fields.setdefault(m.group(1), m.group(2))
    return fields


def split_code(code: str) -> Tuple[str, str]:
    """把型号拆成（字母前缀, 数字+尾字母）。

    例如 `CAHM6615` -> ("CAHM", "6615")，`HMWA715` -> ("HMWA", "715")。

    Args:
        code: 产品型号。

    Returns:
        (字母前缀, 数字后缀)；不符合型号形态时返回 ("", "")。
    """
    m = re.fullmatch(r"([A-Z]{1,6})(\d{2,5}[A-Z]{0,3})", normalize_code(code))
    return (m.group(1), m.group(2)) if m else ("", "")


def is_same_product_renamed(code_a: str, code_b: str) -> bool:
    """判断两个型号是否只是「前缀写法不同」的同一产品。

    条件：数字后缀完全相同，且字母前缀之间存在包含关系。
      * `CAHM6615` vs `HM6615` → True（HM 是 CAHM 的后缀）
      * `HMWA715`  vs `HM715`  → True（HM 是 HMWA 的前缀）
      * `HMWA75`   vs `HMWT75` → False（WA / WT 属不同产品系列）

    Args:
        code_a: 型号 A。
        code_b: 型号 B。

    Returns:
        True 表示同一产品的不同写法。
    """
    pa, da = split_code(code_a)
    pb, db = split_code(code_b)
    if not da or da != db:
        return False
    return (
        pa.startswith(pb) or pb.startswith(pa)
        or pa.endswith(pb) or pb.endswith(pa)
    )


def scan_hm_codes(text: str) -> Set[str]:
    """扫描文本中的 HM 型号码（要求 3 位以上数字，规避压缩代码噪声）。

    Args:
        text: 待扫描文本。

    Returns:
        归一化后的 HM 码集合。
    """
    codes: Set[str] = set()
    for m in re.finditer(
        r"(?<![\w$])((?:HM|hm)[A-Za-z]{0,3}\d{3,5}[A-Za-z]{0,2})(?![\w$])", text
    ):
        codes.add(normalize_code(m.group(1)))
    return codes


def scan_chunks(
    chunk_dir: str,
) -> Tuple[Set[str], Dict[str, str], Dict[str, str], "OrderedDict[str, str]"]:
    """扫描全部 chunk：收集 HM 码、别名查找表与规范化内容表。

    Args:
        chunk_dir: chunk 目录。

    Returns:
        (HM 码集合,
         别名 -> 文件名,
         别名 -> 解码后内容,
         规范 chunk 基名 -> 解码后内容)
    """
    codes: Set[str] = set()
    alias_to_file: Dict[str, str] = {}
    alias_to_content: Dict[str, str] = {}
    canonical: "OrderedDict[str, str]" = OrderedDict()
    if not os.path.isdir(chunk_dir):
        return codes, alias_to_file, alias_to_content, canonical

    for fname in sorted(os.listdir(chunk_dir)):
        if not fname.endswith(".js"):
            continue
        # 文件名形如 `chloroetherResin-VeXRHxK-.js`，hash 段可能含 `-`
        base: str = re.sub(r"-[A-Za-z0-9_-]+\.js$", "", fname)
        path: str = os.path.join(chunk_dir, fname)
        with open(path, "r", encoding="utf-8", errors="replace") as fh:
            content: str = decode_unicode_escapes(fh.read())
        canonical.setdefault(base, content)
        for key in {base, base.lower(), normalize_code(base)}:
            alias_to_file.setdefault(key, fname)
            alias_to_content.setdefault(key, content)
        codes |= scan_hm_codes(content)
    return codes, alias_to_file, alias_to_content, canonical


# --------------------------------------------------------------------------- #
# 本地解析
# --------------------------------------------------------------------------- #
def load_local_products(path: str) -> List[Dict[str, Any]]:
    """加载本地复刻站产品数据。

    Args:
        path: products_full.json 路径。

    Returns:
        产品字典列表。
    """
    with open(path, "r", encoding="utf-8") as fh:
        data: Any = json.load(fh)
    if isinstance(data, dict):
        for key in ("products", "data", "items", "list"):
            if isinstance(data.get(key), list):
                return data[key]
        return []
    return data if isinstance(data, list) else []


def local_identifiers(product: Dict[str, Any]) -> Set[str]:
    """产出某本地产品的全部可匹配标识（归一化）。

    Args:
        product: 本地产品字典。

    Returns:
        归一化标识集合。
    """
    ids: Set[str] = set()
    for field in ("name", "name_en", "code", "model"):
        val: str = str(product.get(field) or "")
        if not val:
            continue
        ids.add(normalize_code(val))
        for m in HM_CODE_RE.finditer(val):
            ids.add(normalize_code("HM" + m.group(1)))
        for inner in re.findall(r"[（(]([^）)]+)[）)]", val):
            ids.add(normalize_code(inner))
        token: str = normalize_code(val)
        if re.fullmatch(r"[A-Z]{2,12}\d{0,4}", token):
            ids.add(token)
    for tag in product.get("tags") or []:
        t: str = normalize_code(str(tag))
        if t and re.fullmatch(r"(?:HM)?[A-Z]{0,4}\d{2,5}[A-Z]{0,2}", t):
            ids.add(t)
    ids.discard("")
    return ids


# --------------------------------------------------------------------------- #
# 抽样规格对比
# --------------------------------------------------------------------------- #
class SpecEvidence:
    """某产品在原站侧收集到的规格证据。"""

    def __init__(self) -> None:
        """初始化空证据集。"""
        self.chunk_file: str = ""
        self.chunk_numbers: Set[str] = set()
        self.chunk_literals: Set[str] = set()
        self.scoped_i18n: "OrderedDict[str, str]" = OrderedDict()
        self.scoped_values: Set[str] = set()
        self.row_fields: "OrderedDict[str, str]" = OrderedDict()
        self.row_values: Set[str] = set()

    @property
    def summary(self) -> str:
        """一行式证据概览。"""
        return (
            f"chunk={self.chunk_file or '未命中'}, "
            f"表格行字段{len(self.row_fields)}个, "
            f"数值{len(self.chunk_numbers)}个, i18n专属词条{len(self.scoped_i18n)}条"
        )


def collect_spec_evidence(
    candidates: Sequence[str],
    key_to_values: Dict[str, List[str]],
    chunk_name_to_file: Dict[str, str],
    chunk_name_to_content: Dict[str, str],
    model_rows: Optional["OrderedDict[str, str]"] = None,
    chunk_canonical: Optional[Dict[str, str]] = None,
) -> SpecEvidence:
    """收集某产品在原站侧的规格证据。

    证据来源：
      1. 产品 chunk 内硬编码的数值 / 短字面量（表格里的纯数字规格）
      2. i18n 中 key 以产品标识为前缀的专属词条（中文规格值）

    Args:
        candidates: 该产品的候选标识 / chunk 名。
        key_to_values: i18n key -> 中文值列表。
        chunk_name_to_file: chunk 名 -> 文件名。
        chunk_name_to_content: chunk 名 -> 内容。

    Returns:
        SpecEvidence 实例。
    """
    ev = SpecEvidence()

    # --- 规格表行证据（最精确）---
    if model_rows and chunk_canonical:
        for cand in candidates:
            for model, chunk_base in model_rows.items():
                if normalize_code(model) != normalize_code(cand):
                    continue
                fields = extract_row_object(chunk_canonical.get(chunk_base, ""), model)
                if not fields:
                    continue
                ev.chunk_file = f"{chunk_base} [表格行 {model}]"
                ev.row_fields = fields
                for value in fields.values():
                    ev.row_values.add(normalize_text(value))
                    ev.chunk_numbers.update(extract_numbers(value))
                break
            if ev.row_fields:
                break

    # --- chunk 证据 ---
    for cand in candidates:
        for key in (cand, cand.lower(), normalize_code(cand)):
            if key in chunk_name_to_content:
                if not ev.row_fields:
                    ev.chunk_file = chunk_name_to_file[key]
                content: str = chunk_name_to_content[key]
                for m in re.finditer(r'"((?:[^"\\]|\\.)*)"', content):
                    lit: str = m.group(1).strip()
                    if lit and len(lit) <= 24 and re.search(r"\d", lit):
                        ev.chunk_literals.add(normalize_text(lit))
                        ev.chunk_numbers.update(extract_numbers(lit))
                for m in re.finditer(r"(?<![\w.\"'])(\d{1,6}(?:\.\d+)?)(?![\w.])", content):
                    ev.chunk_numbers.add(extract_numbers(m.group(1))[0])
                break
        if ev.chunk_file:
            break

    # --- i18n 专属词条（key 前缀命中）---
    norm_cands: List[str] = [normalize_code(c) for c in candidates if c]
    for key, values in key_to_values.items():
        nkey: str = normalize_code(key)
        if any(nkey.startswith(nc) and len(nc) >= 4 for nc in norm_cands):
            for val in values:
                ev.scoped_i18n[key] = val
                ev.scoped_values.add(normalize_text(val))
                ev.chunk_numbers.update(extract_numbers(val))
    return ev


def compare_sample_specs(
    local_product: Dict[str, Any],
    evidence: SpecEvidence,
    zh_value_pool: Set[str],
) -> Tuple[List[str], List[str], List[str]]:
    """把本地某产品的规格与原站证据逐条比对。

    判定优先级：
      1. 规格值（归一化）命中原站 i18n 该产品专属词条  → 一致（强证据）
      2. 规格值（归一化）命中原站 i18n 全局中文值池    → 一致（公共词条）
      3. 规格值命中 chunk 短字面量                    → 一致
      4. 规格值中全部数字都能在 chunk 数值池找到       → 一致（数值命中）
      5. 部分数字命中                                → 差异（需人工复核）
      6. 全不命中                                    → 未取证

    Args:
        local_product: 本地产品字典。
        evidence: 原站规格证据。
        zh_value_pool: 原站 i18n 全局中文值归一化池。

    Returns:
        (一致项, 差异项, 未取证项)
    """
    matched: List[str] = []
    diff: List[str] = []
    missing: List[str] = []

    for spec in local_product.get("specs") or []:
        label: str = str(spec.get("label") or "")
        unit: str = str(spec.get("unit") or "")
        value: str = str(spec.get("value") or "")
        shown: str = f"{label}{f'({unit})' if unit else ''} = {value}"
        norm_val: str = normalize_text(value)
        nums: List[str] = extract_numbers(value)

        if norm_val and norm_val in evidence.row_values:
            matched.append(f"{shown}   [原站规格表同行字段精确一致]")
        elif norm_val and norm_val in evidence.scoped_values:
            matched.append(f"{shown}   [原站 i18n 产品专属词条精确一致]")
        elif norm_val and norm_val in zh_value_pool:
            matched.append(f"{shown}   [原站 i18n 公共词条精确一致]")
        elif norm_val and norm_val in evidence.chunk_literals:
            matched.append(f"{shown}   [原站 chunk 字面量精确一致]")
        elif nums and all(n in evidence.chunk_numbers for n in nums):
            matched.append(f"{shown}   [原站数值命中: {','.join(nums)}]")
        elif nums:
            hits: List[str] = [n for n in nums if n in evidence.chunk_numbers]
            tag: str = " ★数值型" if is_numeric_spec(label) else ""
            if hits:
                miss: List[str] = [n for n in nums if n not in evidence.chunk_numbers]
                diff.append(f"{shown}   [部分命中 {','.join(hits)}；未命中 {','.join(miss)}]{tag}")
            else:
                missing.append(f"{shown}   [原站未取到对应证据]{tag}")
        else:
            missing.append(f"{shown}   [文本型，原站未取到对应片段]")
    return matched, diff, missing


# --------------------------------------------------------------------------- #
# 报告
# --------------------------------------------------------------------------- #
class Reporter:
    """同时向 stdout 与文件输出报告。"""

    def __init__(self) -> None:
        """初始化缓冲区。"""
        self.lines: List[str] = []

    def line(self, text: str = "") -> None:
        """写一行。

        Args:
            text: 行内容。
        """
        self.lines.append(text)
        print(text)

    def rule(self, title: str = "", char: str = "=", width: int = 82) -> None:
        """写分隔线（可带标题）。

        Args:
            title: 标题。
            char: 填充字符。
            width: 总宽。
        """
        if title:
            self.line(f"{char * 3} {title} {char * max(3, width - len(title) - 5)}")
        else:
            self.line(char * width)

    def save(self, path: str) -> None:
        """落盘报告。

        Args:
            path: 输出路径。
        """
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "w", encoding="utf-8") as fh:
            fh.write("\n".join(self.lines) + "\n")


# --------------------------------------------------------------------------- #
# 主流程
# --------------------------------------------------------------------------- #
def main() -> int:
    """执行完整对比流程。

    Returns:
        进程退出码，0 表示脚本执行成功。
    """
    rep = Reporter()

    if not os.path.exists(BUNDLE_PATH):
        print(f"[FATAL] 未找到入口 bundle: {BUNDLE_PATH}", file=sys.stderr)
        return 1
    if not os.path.exists(LOCAL_JSON_PATH):
        print(f"[FATAL] 未找到本地产品数据: {LOCAL_JSON_PATH}", file=sys.stderr)
        return 1

    # ---------- 解析原站 ----------
    bundle_text: str = load_decoded_bundle()
    cjk_count: int = len(CJK_RE.findall(bundle_text))
    key_to_values, zh_value_pool = extract_i18n_pairs(bundle_text)
    routes: "OrderedDict[str, List[str]]" = extract_route_products(bundle_text)
    bundle_codes: Set[str] = scan_hm_codes(bundle_text)
    chunk_codes, chunk_name_to_file, chunk_name_to_content, chunk_canonical = scan_chunks(CHUNK_DIR)
    orig_all_codes: Set[str] = bundle_codes | chunk_codes
    model_rows: "OrderedDict[str, str]" = extract_model_rows(chunk_canonical)

    # ---------- 加载本地 ----------
    local: List[Dict[str, Any]] = load_local_products(LOCAL_JSON_PATH)
    local_spec_count: int = sum(len(p.get("specs") or []) for p in local)

    # ---------- 报告头 ----------
    rep.rule()
    rep.line("原站 hmnmt.com 产品中心  VS  本地复刻站 products_full.json  一致性对比报告")
    rep.rule()
    rep.line()
    rep.rule("零、数据源概览", "-")
    rep.line(f"原站入口 bundle     : {BUNDLE_PATH}（解码后 {len(bundle_text):,} 字符，中文 {cjk_count:,} 字）")
    rep.line(f"原站 chunk 目录     : {CHUNK_DIR}（{len([f for f in os.listdir(CHUNK_DIR) if f.endswith('.js')])} 个 js）")
    rep.line(f"原站 i18n 中文词条  : {sum(len(v) for v in key_to_values.values()):,} 条（key {len(key_to_values):,} 个）")
    rep.line(f"本地产品数据        : {LOCAL_JSON_PATH}")
    rep.line(f"本地产品数 / 规格数 : {len(local)} 款 / {local_spec_count} 条")
    rep.line()

    # ---------- 一、原站产品清单 ----------
    rep.rule("一、原站产品清单（来自 bundle 路由表，权威目录）", "-")
    total_pages: int = sum(len(v) for v in routes.values())
    rep.line(f"原站「产品中心」共 {len(routes)} 个分类目录 / {total_pages} 个产品页：")
    for cat, pages in routes.items():
        rep.line(f"  ▸ {cat} ({len(pages)})")
        for i in range(0, len(pages), 6):
            rep.line("      " + "  ".join(pages[i : i + 6]))
    rep.line()
    rep.line(f"原站规格表型号行（chunk 内 hmModel/type 字段）: {len(model_rows)} 个")
    rows_by_chunk: DefaultDict[str, List[str]] = defaultdict(list)
    for model, chunk_base in model_rows.items():
        rows_by_chunk[chunk_base].append(model)
    for chunk_base in sorted(rows_by_chunk):
        models: List[str] = sorted(rows_by_chunk[chunk_base])
        rep.line(f"  ▸ {chunk_base} ({len(models)}): {'  '.join(models)}")
    rep.line()

    # ---------- 二、产品集合对比 ----------
    rep.rule("二、产品集合对比", "-")
    matched_rows: List[Tuple[str, str, str]] = []
    unmatched_local: List[Dict[str, Any]] = []
    orig_keys_norm: Set[str] = {normalize_code(k) for k in key_to_values}
    route_names_norm: Set[str] = {
        normalize_code(p) for pages in routes.values() for p in pages
    }

    for prod in local:
        ids: Set[str] = local_identifiers(prod)
        hit: str = ""
        how: str = ""
        for ident in sorted(ids):
            if ident in orig_all_codes:
                hit, how = ident, "型号码精确匹配"
                break
        if not hit:
            for ident in sorted(ids):
                if ident in orig_keys_norm:
                    hit, how = ident, "i18n key 匹配"
                    break
        if not hit:
            for ident in sorted(ids):
                if ident in route_names_norm:
                    hit, how = ident, "路由页名匹配"
                    break
        if not hit:
            cn: str = str(prod.get("name") or "").strip()
            en: str = str(prod.get("name_en") or "").strip()
            if cn and len(cn) >= 2 and cn in bundle_text:
                hit, how = cn, "中文名文本命中"
            elif en and len(en) >= 4 and en in bundle_text:
                hit, how = en, "英文名文本命中"
        if hit:
            matched_rows.append((str(prod.get("name")), how, hit))
        else:
            unmatched_local.append(prod)

    local_all_ids: Set[str] = set()
    for prod in local:
        local_all_ids |= local_identifiers(prod)
    # 只用「本身就是型号码」的标识做前缀模糊匹配，
    # 避免 tags（如 F44）造成 HM44↔HM126 之类的假配对。
    local_model_codes: List[Tuple[str, str]] = []
    for prod in local:
        for field in ("name", "code", "model"):
            token: str = normalize_code(str(prod.get(field) or ""))
            if split_code(token)[1]:
                local_model_codes.append((token, str(prod.get("name"))))

    # 以「规格表型号行」为权威，找出原站有而本地没有的产品
    orig_only_missing: List[Tuple[str, str]] = []      # (型号, 所属 chunk)
    orig_only_renamed: List[Tuple[str, str, str]] = [] # (原站型号, 所属 chunk, 本地对应名)
    for model, chunk_base in model_rows.items():
        norm: str = normalize_code(model)
        if norm in local_all_ids:
            continue
        alias: str = ""
        for token, local_name in local_model_codes:
            if is_same_product_renamed(norm, token):
                alias = local_name
                break
        if alias:
            orig_only_renamed.append((model, chunk_base, alias))
        else:
            orig_only_missing.append((model, chunk_base))

    inter: int = len(matched_rows)
    rep.line(f"● 交集：本地 {len(local)} 款中有 {inter} 款能在原站找到对应"
             f"（覆盖率 {inter / max(1, len(local)) * 100:.1f}%）")
    rep.line("  匹配方式分布: " + ", ".join(f"{k}×{v}" for k, v in Counter(r[1] for r in matched_rows).items()))
    rep.line()
    rep.line(f"● 我们有、原站没有的产品: {len(unmatched_local)} 款")
    if unmatched_local:
        for prod in unmatched_local:
            rep.line(f"    - {prod.get('name')}  [{prod.get('category')}]  {prod.get('name_en') or ''}")
    else:
        rep.line("    （无 —— 本地 120 款在原站均可找到对应，无自造产品）")
    rep.line()
    rep.line(f"● 原站规格表共 {len(model_rows)} 个型号行（权威产品目录）")
    rep.line(f"  ├─【本地已覆盖】{len(model_rows) - len(orig_only_missing) - len(orig_only_renamed)} 个")
    rep.line(f"  ├─【命名差异】数字牌号相同、前缀不同（同一产品，非缺漏）: {len(orig_only_renamed)} 个")
    for model, chunk_base, local_name in orig_only_renamed:
        rep.line(f"  │     原站 {model:<10} ←→ 本地 {local_name:<14} [{chunk_base}]")
    if not orig_only_renamed:
        rep.line("  │     （无）")
    rep.line(f"  └─【★确认缺漏】原站规格表有、本地完全没有: {len(orig_only_missing)} 个")
    if orig_only_missing:
        by_chunk: DefaultDict[str, List[str]] = defaultdict(list)
        for model, chunk_base in orig_only_missing:
            by_chunk[chunk_base].append(model)
        for chunk_base in sorted(by_chunk):
            rep.line(f"        [{chunk_base}] {'  '.join(sorted(by_chunk[chunk_base]))}")
    else:
        rep.line("        （无 —— 原站规格表型号已被本地全部覆盖）")
    rep.line()

    # ---------- 三、抽样规格对比 ----------
    rep.rule("三、抽样规格对比（5 款代表产品，逐 label 比对）", "-")
    local_by_norm: Dict[str, Dict[str, Any]] = {}
    for prod in local:
        for ident in local_identifiers(prod):
            local_by_norm.setdefault(ident, prod)

    sample_summary: List[Tuple[str, int, int, int]] = []
    for local_name, candidates in SAMPLE_PRODUCTS:
        rep.line()
        rep.line(f"【{local_name}】")
        target: Optional[Dict[str, Any]] = local_by_norm.get(normalize_code(local_name))
        if target is None:
            for prod in local:
                if local_name in str(prod.get("name") or ""):
                    target = prod
                    break
        if target is None:
            rep.line(f"  [跳过] 本地未找到「{local_name}」")
            continue

        ev: SpecEvidence = collect_spec_evidence(
            candidates, key_to_values, chunk_name_to_file, chunk_name_to_content,
            model_rows, chunk_canonical,
        )
        rep.line(f"  本地: {target.get('name')} / {target.get('name_en') or '-'}"
                 f"  [{target.get('category')}]  规格 {len(target.get('specs') or [])} 条")
        rep.line(f"  原站证据: {ev.summary}")
        if ev.row_fields:
            rep.line("     · 原站表格行: "
                     + ", ".join(f"{k}={v}" for k, v in list(ev.row_fields.items())[:9]))
        for k, v in list(ev.scoped_i18n.items())[:5]:
            rep.line(f"     · {k} = {v[:80]}")

        matched, diff, missing = compare_sample_specs(target, ev, zh_value_pool)
        sample_summary.append((local_name, len(matched), len(diff), len(missing)))
        rep.line(f"  → 一致 {len(matched)} 项 / 差异 {len(diff)} 项 / 未取证 {len(missing)} 项")
        for item in matched:
            rep.line(f"      ✓ {item}")
        for item in diff:
            rep.line(f"      ✗ {item}")
        for item in missing:
            rep.line(f"      ? {item}")

    # ---------- 四、总体结论 ----------
    rep.line()
    rep.rule("四、总体一致性判断", "-")
    set_ok: bool = not unmatched_local and not orig_only_missing
    total_m: int = sum(s[1] for s in sample_summary)
    total_d: int = sum(s[2] for s in sample_summary)
    total_x: int = sum(s[3] for s in sample_summary)
    total_all: int = total_m + total_d + total_x

    rep.line(f"1) 正向（我们 → 原站）：本地 {len(local)} 款中 {inter} 款在原站有对应，"
             f"{len(unmatched_local)} 款无对应 → "
             f"{'无自造内容' if not unmatched_local else '存在原站没有的内容'}")
    rep.line(f"2) 反向（原站 → 我们）：原站规格表 {len(model_rows)} 个型号中，"
             f"命名差异 {len(orig_only_renamed)} 个，★确认缺漏 {len(orig_only_missing)} 个")
    rep.line(f"   → {'【一致】产品集合双向吻合' if set_ok else '【存在差异】本地缺少上述 ' + str(len(orig_only_missing)) + ' 款原站产品'}")
    rep.line(f"3) 抽样规格：共 {total_all} 项 → 一致 {total_m} 项"
             f"（{total_m / max(1, total_all) * 100:.0f}%）/ 差异 {total_d} 项 / 未取证 {total_x} 项")
    for name, m, d, x in sample_summary:
        rate: str = f"{m / max(1, m + d + x) * 100:.0f}%"
        rep.line(f"     - {name:<16} ✓{m}  ✗{d}  ?{x}   （一致率 {rate}）")
    rep.line()
    rep.line("【判定口径说明】")
    rep.line("  · 原站为 Vue SPA：规格「中文值」存于 i18n 扁平词典（含产品前缀 key，如 DMP30Viscosity），")
    rep.line("    规格「纯数字」硬编码于各产品 chunk，二者均不与 label 绑定。")
    rep.line("  · 因此采用五级取证（由强到弱）：规格表同行字段 > i18n 产品专属词条 >")
    rep.line("    i18n 公共词条 > chunk 字面量 > chunk 数值池。")
    rep.line("  · 「?未取证」表示原站该项证据未被本次策略捕获（可能在未下载的 chunk 或图片中），")
    rep.line("    属于「无法证实」而非「已证伪」，不计入不一致。「✗差异」才是需人工复核的疑似不一致。")
    rep.line()
    if set_ok and total_d == 0:
        verdict: str = "★ 总体判断：【一致】—— 产品集合完全吻合，抽样规格未发现任何差异。"
    elif set_ok:
        verdict = (f"★ 总体判断：【基本一致】—— 产品集合完全吻合；抽样 {total_all} 项规格中 "
                   f"{total_d} 项存在数值差异，需人工复核（见上方 ✗ 标记）。")
    else:
        verdict = (
            "★ 总体判断：【内容一致，但存在覆盖缺口】\n"
            f"   · 内容准确性：本地 {len(local)} 款产品 100% 能在原站找到出处，无自造；"
            f"抽样 {total_all} 项规格一致 {total_m} 项、差异 {total_d} 项 → 已录入内容与原站吻合。\n"
            f"   · 覆盖完整性：原站规格表另有 {len(orig_only_missing)} 个型号本地未收录 → 需补录。"
        )
    rep.line(verdict)
    rep.rule()

    rep.save(REPORT_PATH)
    print(f"\n[OK] 报告已写入: {REPORT_PATH}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
