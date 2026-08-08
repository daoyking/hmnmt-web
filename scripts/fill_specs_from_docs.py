#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""用 5 份产品 Word 文档（已提取为 JSON）的权威原文规格，回填湖北鸿萌产品数据库。

这是一次「用权威源校准真值」的数据回填：把 `backend/products_full.json` /
`backend/products_seed.json` / `backend/site.db` 里 `source == "best-effort"`
且 `pending_verification == true` 的规格条目，替换成 Word 文档里的**逐字原文**，
并置为 `source == "original"` / `pending_verification == false`。

源文件（只读，脚本绝不修改）::

    scripts/_doc_src/doc1.json  功能性树脂
    scripts/_doc_src/doc2.json  催化剂与助剂
    scripts/_doc_src/doc3.json  环氧稀释剂
    scripts/_doc_src/doc4.json  胺类产品
    scripts/_doc_src/doc5.json  固化剂

核心原则：

1. **数值逐字保留**。除首尾空白（``strip()``）外不做任何改写、不归一化数字格式。
   ``"184-190"`` / ``"Max1000"`` / ``"≤0.40"`` / ``"160~260（25°C）"`` 原样落库。
2. **只动 best-effort**。已经是 ``original`` 的条目一律不覆盖，但会与文档比对并在
   报告中列出差异，供人工复核。
3. **匹配不上就不写**。任何未匹配的产品 / 标签都保持原样，并在报告里给出原因。

用法::

    python3 scripts/fill_specs_from_docs.py --dry-run      # 只打印将改什么
    python3 scripts/fill_specs_from_docs.py                # 备份后写盘
    python3 scripts/fill_specs_from_docs.py --add-missing-labels
    python3 scripts/fill_specs_from_docs.py --no-fill-empty
    python3 scripts/fill_specs_from_docs.py --report-json out.json
"""

from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import sqlite3
import subprocess
import sys
import time
from collections import Counter, OrderedDict, defaultdict
from dataclasses import dataclass, field
from typing import Dict, Iterable, List, Optional, Sequence, Tuple

# --------------------------------------------------------------------------- #
# 路径与常量
# --------------------------------------------------------------------------- #

SCRIPT_DIR: str = os.path.dirname(os.path.abspath(__file__))
ROOT_DIR: str = os.path.dirname(SCRIPT_DIR)
DOC_SRC_DIR: str = os.path.join(SCRIPT_DIR, "_doc_src")
BACKEND_DIR: str = os.path.join(ROOT_DIR, "backend")

PRODUCTS_FULL_PATH: str = os.path.join(BACKEND_DIR, "products_full.json")
PRODUCTS_SEED_PATH: str = os.path.join(BACKEND_DIR, "products_seed.json")
SITE_DB_PATH: str = os.path.join(BACKEND_DIR, "site.db")

BACKUP_SUFFIX: str = "bak-specdoc"

#: 文档编号 -> 产品品类
DOC_CATEGORY: Dict[int, str] = {
    1: "功能性树脂",
    2: "催化剂与助剂",
    3: "环氧稀释剂",
    4: "胺类产品",
    5: "固化剂",
}

#: 表格 / 段落里代表「无数据」的占位文本
EMPTY_VALUE_TOKENS: Tuple[str, ...] = ("", "-", "--", "---", "----", "-----", "------", "-------", "—", "－")

#: 规格来源优先级（数字越大越权威）。同一 (品类, 型号, 标签) 冲突时高优先级胜出。
PRIORITY_DETAIL: int = 100      # 3 列明细表 / 段落「技术指标」小节
PRIORITY_SECTION: int = 80      # 产品区间内、「技术指标」小节之外的 key:value 行
PRIORITY_TABLE_1: int = 60      # 汇总表（文档中较早出现的那张）
PRIORITY_TABLE_2: int = 55
PRIORITY_TABLE_3: int = 50
PRIORITY_CROSS_FAMILY: int = 40  # 固化剂跨族回退（同型号在另一张族表里的列）
PRIORITY_DERIVED: int = 20       # 由同一产品原文子句 / 同义键派生

#: 产品型号识别正则（必须含数字，避免把 "HMDA" 之类缩写误判为型号）
MODEL_TOKEN_RE = re.compile(r"HM-?[A-Za-z]{0,4}\d[\dA-Za-z\-]*")

#: 段落 "key：value" 分隔符
KV_SPLIT_RE = re.compile(r"[：:]")

#: 段落规格块的硬停止键（这些是章节标题，不是规格项）
HARD_STOP_KEYS: frozenset = frozenset(
    {
        "特性", "产品特性", "关键特性说明", "Properties", "Key Properties",
        "主要应用", "主要应用领域", "应用领域", "Main Application", "Main Application Fields",
        "化学特性", "化学性质", "反应性", "Reactivity", "Reaction",
        "储存", "储存条件", "Storage", "Storage Conditions",
        "包装", "Packaging", "安全", "安全性提示", "Safety", "注意事项",
    }
)

#: 段落规格块遇到该前缀立即停止（英文孪生块的起点）
HARD_STOP_PREFIXES: Tuple[str, ...] = ("Technical Specifications", "技术指标")

#: 段落键前缀的列表编号（"5.毒性" / "3.安全与储存" / "(1) 固化剂"），归一化时剥离。
#: 只匹配「数字 + 分隔符」的完整编号，因此 "1,5-戊二胺（尸胺）" 这类化学名不会被误剥。
LIST_PREFIX_RE = re.compile(r"^\s*(?:[（(]\d{1,2}[）)]|\d{1,2}\s*[.、．])\s*")

#: Word 里表示「空行」的不可见字符（零宽连接符 / 不换行空格）。判断段落是否为空时视同空白。
INVISIBLE_BLANK_CHARS: str = "\u200b\u200c\u200d\ufeff\u00a0\u3000"

#: 中文子句分隔符（用于从一句话里切出「溶解性 / 气味」等子句，切出的仍是原文连续片段）
CLAUSE_SPLIT_RE = re.compile(r"[，,；;。!！]")

#: 产品区间回溯时允许的「连续非空但不含产品标识」的行数上限。
#: 取 3 是为了既能吃下「中文简介 + 英文品名 + 英文简介」三连行，
#: 又不会翻过上一款产品的应用段落（那里常顺带提到本款型号，见 doc4 HM230 应用段提到 HM400）。
REGION_BACKTRACK_GAP: int = 3

#: 段落 key（归一化后） -> 数据库 label
PARAGRAPH_LABEL_ALIASES: Dict[str, str] = {
    # 中文
    "外观": "外观",
    "粘度": "粘度",
    "溶解性": "溶解性",
    "沸点": "沸点",
    "熔点": "熔点",
    "闪点": "闪点",
    "密度": "密度",
    "含量": "含量",
    "水分": "水分",
    "分子量": "分子量",
    "分子式": "分子式",
    "化学式": "化学式",
    "色值": "色值",
    "色度": "色度",
    "色度(apha)": "色度",
    "胺值": "胺值",
    "胺值(mgkoh/g)": "胺值",
    "活泼氢当量": "活泼氢当量",
    "ahew活泼氢当量": "AHEW活泼氢当量",
    "官能度": "官能度",
    "总胺值": "总胺值",
    "伯胺率": "伯胺率",
    "碱性": "碱性",
    "物理性质": "物理性质",
    "低挥发性": "低挥发性",
    "挥发性": "挥发性",
    "气味": "气味",
    "毒性": "毒性",
    "反应活性": "反应活性",
    "反应性": "反应活性",          # doc2/doc3/doc4 的「特性 / 化学性质」小节用「反应性」
    "溶解度": "溶解性",
    "纯度": "纯度",
    "相对密度": "相对密度",
    "凝胶时间": "凝胶时间",
    "安全性": "安全性",
    "操作": "操作",
    "操作指南": "操作",            # doc2/doc4「安全与储存」小节
    "操作说明": "操作",
    "操作指导": "操作",
    "储存": "储存",
    "储存条件": "储存",            # doc2/doc4「安全与储存」小节
    # 英文（doc3 的 HM-xxx 小节用英文键）
    "appearance": "外观",
    "viscosity": "粘度",
    "viscosity(cps/25℃)": "粘度",
    "epoxyvalue(eq/100g)": "环氧值",
    "organochlorine(eq/100g)": "有机氯",
    "inorganicchlorine(mg/kg)": "无机氯",
    "epoxyequivalent(g/equivalent)": "环氧当量",
    "color(apha)": "色度",
    "solubility": "溶解性",
    "water": "水分",               # doc3 HM-691 小节写作 "Water:≤0.1"
    "watercontent": "水分",
    "moisture": "水分",
    "moisturecontent": "水分",
    "purity": "纯度",
}

#: 表格列头（归一化后） -> 数据库 label；None 表示显式忽略该列
TABLE_COLUMN_ALIASES: Dict[str, Optional[str]] = {
    # --- 共用 / 键列 ---
    "hm型号": None,
    "hmmodel": None,
    "type": None,
    "通用型号": None,
    "化学名": None,
    "主要特性": None,
    "主要用途": None,
    "remarks": None,
    "properties": None,
    "application": None,
    # --- doc1 3 列明细表（项目列的取值） ---
    "外观": "外观",
    "色度": "色度",
    "环氧当量": "环氧当量",
    "粘度": "粘度",
    "总氯": "总氯",
    "无机氯": "无机氯",
    "可水解氯": "可水解氯",
    "水份": "水份",
    "软化点": "软化点",
    "挥发份": "挥发份",
    "固形份": "固含量",       # 文档写「固形份」，库里统一叫「固含量」
    "固含量": "固含量",
    "溶剂": "溶剂",
    # --- doc1 汇总表 ---
    "色号": "色号",
    "环氧当量g/eq": "环氧当量",
    "粘度mpa.s/25℃": "粘度",
    "水解氯ppm": "可水解氯",
    "无机氯ppm": "无机氯",
    "软点℃": "软化点",
    "挥发份%": "挥发份",
    "色号gardner": "色号",
    "羟值ohvalue(solids)": "羟值",      # 部分表该列实际填的是 Tg，解析时特判
    "酸值(mgkoh/g)": "酸值",
    "ph值/酸值": "PH值",                # 部分单元格内联「酸值...」，解析时特判
    "氯含量%": None,
    "表观密度": None,
    # --- doc3 汇总表 ---
    "色号(apha)": "色号",
    "粘度(mpa.s/25℃)": "粘度",
    "纯度(%)": "纯度",
    "总氯ppm": "总氯",
    "总氯ppm ": "总氯",
    "环氧值eq/100g": "环氧值",
    "环氧值(eq/100g)": "环氧值",
    "无机氯mg/kg": "无机氯",
    "无机氯(mg/kg)": "无机氯",
    "易皂化氯%": "易皂化氯",
    # --- doc5 固化剂汇总表 ---
    "color(g/h)": "色度",
    "viscosity(cps/25℃)": "粘度",
    "aminevalue(mgkoh/g)": "胺值",
    "a.h.e.w(ahew)": "A.H.E.W",
    "ratio(eew=190)": "配比(EEW=190)",
    "relativedensity(25℃)": "相对密度",
    "geltime(100g/25℃)": "凝胶时间",
    "appearance": "外观",          # doc5 酚醛胺表表头为英文 Appearance
}

#: 固化剂三张汇总表的族名（用于区分 HM6611 与 CAHM6611）
CURING_FAMILY_POLYETHERAMINE: str = "聚醚胺"
CURING_FAMILY_PHENALKAMINE: str = "酚醛胺"
CURING_FAMILY_CYCLOALIPHATIC: str = "脂环胺"

#: 非 CAHM 前缀的固化剂按此顺序在三张表里找
CURING_FAMILY_LOOKUP_ORDER: Tuple[str, ...] = (
    CURING_FAMILY_POLYETHERAMINE,
    CURING_FAMILY_PHENALKAMINE,
    CURING_FAMILY_CYCLOALIPHATIC,
)


# --------------------------------------------------------------------------- #
# 通用工具
# --------------------------------------------------------------------------- #


def normalize_key(text: str) -> str:
    """把表格列头 / 段落键归一化，用于查别名表。

    统一全角括号与冒号、去掉所有空白、转小写。**只用于键匹配，绝不作用于值。**

    Args:
        text: 原始键文本。

    Returns:
        归一化后的键。
    """
    if not text:
        return ""
    result: str = text
    for src, dst in (("（", "("), ("）", ")"), ("：", ":"), ("　", " ")):
        result = result.replace(src, dst)
    result = re.sub(r"\s+", "", result)
    return result.lower()


def normalize_paragraph_key(text: str) -> str:
    """把段落里的 key 归一化，先剥掉列表编号再走 :func:`normalize_key`。

    文档里同一个规格键可能写成 ``"毒性"``、``"5.毒性"``、``"(1) 毒性"``，
    必须先去掉编号才能查别名表。

    Args:
        text: 段落 key 原文。

    Returns:
        归一化后的键。

    Examples:
        >>> normalize_paragraph_key("5.毒性")
        '毒性'
        >>> normalize_paragraph_key("1,5-戊二胺（尸胺，Cadaverine）")
        '1,5-戊二胺(尸胺,cadaverine)'
    """
    if not text:
        return ""
    return normalize_key(LIST_PREFIX_RE.sub("", text, count=1) or text)


def normalize_model(text: str) -> str:
    """把产品型号归一化用于匹配（大写、去空白与连字符）。

    连字符差异是文档与库之间最常见的写法分歧（doc1 写 ``HM215``、doc3 写 ``HM-215``、
    库里是 ``HM-215``），统一去掉 ``-`` / ``_`` / 空白后即可互相命中。

    Args:
        text: 型号文本，如 ``"HM-207"`` / ``"HM901-75"``。

    Returns:
        归一化型号，如 ``"HM207"`` / ``"HM90175"``。
    """
    if not text:
        return ""
    return re.sub(r"[\s\-_]+", "", text).upper()


def is_blank_line(text: str) -> bool:
    """判断段落是否为「视觉空行」（含零宽字符 / 不换行空格）。

    Args:
        text: 段落文本。

    Returns:
        视为空行时返回 True。
    """
    return not text.strip(INVISIBLE_BLANK_CHARS + " \t\r\n")


def split_clauses(text: str) -> List[str]:
    """把一句话按中文标点切成子句，供「原文子句抽取」使用。

    切出的每个子句都是原文的**连续片段**，不做任何改写。

    Args:
        text: 原文句子。

    Returns:
        非空子句列表。
    """
    return [part.strip() for part in CLAUSE_SPLIT_RE.split(text) if part.strip()]


def leading_number(text: str) -> Optional[float]:
    """取文本中第一个数字（用于判断某列的取值量级是否与列头相符）。

    Args:
        text: 单元格原文，如 ``"Min99.5"`` / ``"0.28-0.35"``。

    Returns:
        第一个数字，取不到返回 None。
    """
    match = re.search(r"\d+(?:\.\d+)?", text)
    return float(match.group(0)) if match else None


#: Word->JSON 提取时在数字片段内部产生的换行/多余空格伪影（并非真值的一部分）。
#: doc4 的「总胺值: 8. 10-8.70 」即典型案例；同文档英文孪生节写作 8.10–8.70，
#: 证明真值为 8.10-8.70。仅当空格两侧均为数值片段（数字 / 小数点 / 连字符）时才折叠，
#: 不会误伤 "Approx. 250 °C"、"Clear, Colourless, Oily Liquid" 等含字母的真实空格。
_NUM_WS_ARTIFACT_1: "re.Pattern[str]" = re.compile(r"(?<=\d\.)\s+(?=\d)")  # "8. 10" -> "8.10"
_NUM_WS_ARTIFACT_2: "re.Pattern[str]" = re.compile(r"(?<=\d)-\s+(?=\d)")   # "0.98- 1.06" -> "0.98-1.06"


def clean_value(text: Optional[str]) -> str:
    """清洗单元格 / 段落值：仅去除首尾空白（含全角空格），内部逐字保留。

    唯一例外：折叠落在数值片段内部的换行空格伪影（见 ``_NUM_WS_ARTIFACT_*``），
    这类空格来自 Word->JSON 的断行，并非规格真值。其余一律逐字保留，不做任何
    数字格式归一化（如 "184-190"、"Max1000"、"≤0.40"、"160~260（25°C）" 原样保留）。

    Args:
        text: 原始文本。

    Returns:
        清洗后的逐字文本。
    """
    if text is None:
        return ""
    value: str = text.replace("\u3000", " ").strip()
    # 折叠数值片段内部的断行空格伪影（不影响真实空格）。
    value = _NUM_WS_ARTIFACT_1.sub("", value)
    value = _NUM_WS_ARTIFACT_2.sub("-", value)
    return value


def is_empty_value(text: str) -> bool:
    """判断一个规格值是否为「无数据」占位。

    Args:
        text: 已清洗的文本。

    Returns:
        为空或为占位符时返回 True。
    """
    return text.strip() in EMPTY_VALUE_TOKENS


def load_doc(doc_no: int) -> List[dict]:
    """读取一份文档 JSON 并返回其 blocks 列表（只读）。

    Args:
        doc_no: 文档编号 1~5。

    Returns:
        blocks 列表。

    Raises:
        FileNotFoundError: 源文件缺失。
        ValueError: 结构不符合预期。
    """
    path: str = os.path.join(DOC_SRC_DIR, "doc%d.json" % doc_no)
    if not os.path.exists(path):
        raise FileNotFoundError("缺少源文件: %s" % path)
    with open(path, "r", encoding="utf-8") as handle:
        payload = json.load(handle)
    blocks = (payload.get("content") or {}).get("blocks")
    if not isinstance(blocks, list):
        raise ValueError("doc%d.json 结构异常：找不到 content.blocks" % doc_no)
    return blocks


def table_to_rows(table: dict) -> List[List[str]]:
    """把扁平 cells 数组还原成二维行数组。

    Args:
        table: ``{"col_count": N, "row_count": M, "cells": [...]}``。

    Returns:
        ``M`` 行 ``N`` 列的字符串矩阵（未 strip，保留原文）。
    """
    col_count: int = int(table.get("col_count") or 0)
    row_count: int = int(table.get("row_count") or 0)
    cells: List[dict] = table.get("cells") or []
    if col_count <= 0 or row_count <= 0:
        return []
    rows: List[List[str]] = []
    for row_index in range(row_count):
        row: List[str] = []
        for col_index in range(col_count):
            flat_index: int = row_index * col_count + col_index
            cell = cells[flat_index] if flat_index < len(cells) else None
            row.append((cell or {}).get("text") or "")
        rows.append(row)
    return rows


def paragraph_text(block: dict) -> str:
    """取段落块的文本（非段落块返回空串）。

    Args:
        block: 文档块。

    Returns:
        段落文本。
    """
    if block.get("type") != "paragraph":
        return ""
    return clean_value(block.get("text"))


# --------------------------------------------------------------------------- #
# 数据模型
# --------------------------------------------------------------------------- #


@dataclass
class SpecValue:
    """一条来自文档的权威规格值。"""

    value: str
    unit_hint: str = ""
    origin: str = ""
    priority: int = 0
    note: str = ""


@dataclass
class DocRecord:
    """文档中某一款产品的全部规格。"""

    category: str
    display_key: str
    origin: str
    values: "OrderedDict[str, SpecValue]" = field(default_factory=OrderedDict)
    unmapped: List[Tuple[str, str]] = field(default_factory=list)

    def put(self, label: str, spec: SpecValue, conflicts: List[dict]) -> None:
        """按优先级写入一条规格，冲突时记录。

        Args:
            label: 数据库标签。
            spec: 规格值。
            conflicts: 冲突收集列表（原地追加）。
        """
        existing: Optional[SpecValue] = self.values.get(label)
        if existing is None:
            self.values[label] = spec
            return
        if existing.value == spec.value:
            return
        if spec.priority > existing.priority:
            winner, loser = spec, existing
            self.values[label] = spec
        else:
            winner, loser = existing, spec
        conflicts.append(
            {
                "category": self.category,
                "product_key": self.display_key,
                "label": label,
                "kept_value": winner.value,
                "kept_origin": winner.origin,
                "dropped_value": loser.value,
                "dropped_origin": loser.origin,
            }
        )


@dataclass
class ParagraphSection:
    """段落型文档里的一个「技术指标」小节。"""

    doc_no: int
    category: str
    header_index: int
    context: str
    items: List[Tuple[str, str]] = field(default_factory=list)


@dataclass
class DocIndex:
    """全部文档的解析结果。"""

    #: (品类, 族名, 归一化型号) -> DocRecord
    by_model: Dict[Tuple[str, str, str], DocRecord] = field(default_factory=dict)
    #: 段落小节（按品类分组）
    sections_by_category: Dict[str, List[ParagraphSection]] = field(default_factory=lambda: defaultdict(list))
    conflicts: List[dict] = field(default_factory=list)
    parse_notes: List[str] = field(default_factory=list)
    detail_table_bindings: List[dict] = field(default_factory=list)

    def record_for(self, category: str, family: str, model: str) -> Optional[DocRecord]:
        """按 (品类, 族名, 型号) 取记录。

        Args:
            category: 产品品类。
            family: 族名（仅固化剂使用，其余传空串）。
            model: 归一化型号。

        Returns:
            匹配到的 DocRecord，否则 None。
        """
        return self.by_model.get((category, family, model))

    def ensure_record(self, category: str, family: str, model: str, display_key: str, origin: str) -> DocRecord:
        """取或建一条记录。

        Args:
            category: 产品品类。
            family: 族名。
            model: 归一化型号。
            display_key: 展示用型号原文。
            origin: 来源描述。

        Returns:
            DocRecord 实例。
        """
        key = (category, family, model)
        record = self.by_model.get(key)
        if record is None:
            record = DocRecord(category=category, display_key=display_key, origin=origin)
            self.by_model[key] = record
        return record


# --------------------------------------------------------------------------- #
# 表格解析
# --------------------------------------------------------------------------- #


def map_table_columns(header: Sequence[str]) -> List[Optional[str]]:
    """把表头映射成数据库 label 列表。

    Args:
        header: 表头单元格文本序列。

    Returns:
        与表头等长的列表，元素为 DB label 或 None（忽略/未识别）。
    """
    mapped: List[Optional[str]] = []
    for raw in header:
        key: str = normalize_key(raw)
        mapped.append(TABLE_COLUMN_ALIASES.get(key))
    return mapped


def ingest_summary_table(
    index: DocIndex,
    category: str,
    family: str,
    rows: List[List[str]],
    origin_prefix: str,
    priority: int,
    unmapped_columns: List[dict],
) -> int:
    """解析一张「每行一款产品」的汇总表。

    Args:
        index: 全局文档索引。
        category: 产品品类。
        family: 族名（固化剂用，其余传 ""）。
        rows: 表格二维数组（含表头行）。
        origin_prefix: 来源描述前缀，如 ``"doc1 表@627"``。
        priority: 优先级。
        unmapped_columns: 未识别列的收集列表。

    Returns:
        成功解析的产品行数。
    """
    if len(rows) < 2:
        return 0
    header: List[str] = [clean_value(cell) for cell in rows[0]]
    label_map: List[Optional[str]] = map_table_columns(header)

    for col_index, raw_header in enumerate(header):
        if label_map[col_index] is None and normalize_key(raw_header) not in TABLE_COLUMN_ALIASES:
            unmapped_columns.append(
                {"origin": origin_prefix, "column_index": col_index, "header": raw_header}
            )

    parsed_rows: int = 0
    for row in rows[1:]:
        model_raw: str = clean_value(row[0] if row else "")
        if not model_raw or is_empty_value(model_raw):
            continue
        model_norm: str = normalize_model(model_raw)
        if not model_norm.startswith("HM"):
            continue
        record: DocRecord = index.ensure_record(
            category=category,
            family=family,
            model=model_norm,
            display_key=model_raw,
            origin="%s 行[%s]" % (origin_prefix, model_raw),
        )
        parsed_rows += 1
        for col_index, label in enumerate(label_map):
            if label is None or col_index == 0 or col_index >= len(row):
                continue
            raw_value: str = clean_value(row[col_index])
            if is_empty_value(raw_value):
                continue
            resolved_label, resolved_value, note = _apply_cell_special_rules(
                header[col_index], label, raw_value
            )
            if resolved_label is None:
                index.parse_notes.append(
                    "[需人工确认] %s 行[%s] 列「%s」原文 %r 无法安全拆出数值，已跳过"
                    % (origin_prefix, model_raw, header[col_index], raw_value)
                )
                continue
            record.put(
                resolved_label,
                SpecValue(
                    value=resolved_value,
                    unit_hint=_unit_hint_from_header(header[col_index]),
                    origin="%s 行[%s] 列「%s」" % (origin_prefix, model_raw, header[col_index]),
                    priority=priority,
                    note=note,
                ),
                index.conflicts,
            )
    return parsed_rows


def _apply_cell_special_rules(
    header: str, label: str, raw_value: str
) -> Tuple[Optional[str], str, str]:
    """处理少数「单元格内联了标签」的特殊列。

    doc1 丙烯酸树脂表的「羟值」列在部分表里实际填的是 ``Tg:53``；
    「PH值/酸值」列在 HMWA72 行填的是 ``酸值20~24mgKOH/g``。
    这里只做**标签剥离**，不改写任何数字。

    Args:
        header: 该列表头原文。
        label: 别名表给出的默认 label。
        raw_value: 已 strip 的单元格原文。

    Returns:
        ``(label 或 None, value, note)``；label 为 None 表示需人工确认、跳过。
    """
    header_key: str = normalize_key(header)

    if header_key == "羟值ohvalue(solids)":
        match = re.match(r"^Tg\s*[:：]\s*(.+)$", raw_value)
        if match:
            return "Tg", match.group(1).strip(), "cell-inline-label:Tg"
        return label, raw_value, ""

    if header_key == "ph值/酸值":
        if raw_value.startswith("酸值"):
            remainder: str = raw_value[len("酸值"):].strip()
            unit_match = re.match(r"^(.*?)(mgKOH/g)$", remainder, flags=re.IGNORECASE)
            if unit_match and unit_match.group(1).strip():
                return "酸值", unit_match.group(1).strip(), "cell-inline-label+unit:酸值/mgKOH/g"
            if remainder:
                return "酸值", remainder, "cell-inline-label:酸值"
            return None, raw_value, ""
        return "PH值", raw_value, ""

    return label, raw_value, ""


def _unit_hint_from_header(header: str) -> str:
    """从表头里抽出单位提示（仅在库中该标签无单位时才会被使用）。

    Args:
        header: 表头原文，如 ``"粘度mPa.s/25℃"`` / ``"色号（APHA）"``。

    Returns:
        单位字符串，取不到则返回 ""。
    """
    cleaned: str = clean_value(header)
    paren = re.search(r"[（(]([^（）()]+)[）)]\s*$", cleaned)
    if paren:
        candidate = paren.group(1).strip()
        if candidate and not re.fullmatch(r"[\u4e00-\u9fff]+", candidate):
            return candidate
    tail = re.search(r"([A-Za-z%℃./\d]+(?:/[A-Za-z\d℃.]+)?)\s*$", cleaned)
    if tail:
        candidate = tail.group(1).strip()
        if candidate and not candidate.isdigit():
            return candidate
    return ""


# --------------------------------------------------------------------------- #
# 段落解析
# --------------------------------------------------------------------------- #


def extract_paragraph_sections(blocks: List[dict], doc_no: int, category: str) -> List[ParagraphSection]:
    """抽取文档里所有「技术指标：」段落小节。

    小节的规格行从「技术指标」标题的下一行开始，遇到英文孪生块标题、章节标题、
    空值行或无冒号行即停止。

    Args:
        blocks: 文档块列表。
        doc_no: 文档编号。
        category: 产品品类。

    Returns:
        ParagraphSection 列表。
    """
    sections: List[ParagraphSection] = []
    for index, block in enumerate(blocks):
        text: str = paragraph_text(block)
        if not text or "技术指标" not in text:
            continue

        context_parts: List[str] = []
        cursor: int = index - 1
        # 回溯窗口取 20 段：足够覆盖「产品简介 -> 技术指标」之间夹着的英文品名/描述，
        # 又不会无限往前吞掉上款产品。真正决定归属的是「距技术指标最近的产品标识」
        # （见 match_sections_to_products 的距离策略），故窗口大小不影响正确归属。
        while cursor >= 0 and len(context_parts) < 20:
            previous: str = paragraph_text(blocks[cursor])
            cursor -= 1
            if previous:
                context_parts.append(previous)
        context: str = "\n".join(reversed(context_parts))

        items: List[Tuple[str, str]] = []
        blank_run: int = 0
        for offset in range(1, 45):
            line_index: int = index + offset
            if line_index >= len(blocks):
                break
            block_at = blocks[line_index]
            if block_at.get("type") != "paragraph":
                break
            line: str = paragraph_text(block_at)
            if not line:
                blank_run += 1
                if blank_run > 2:
                    break
                continue
            blank_run = 0
            if line.startswith(HARD_STOP_PREFIXES):
                break
            parts = KV_SPLIT_RE.split(line, maxsplit=1)
            if len(parts) != 2:
                break
            key: str = parts[0].strip()
            value: str = parts[1].strip()
            if key in HARD_STOP_KEYS:
                break
            if not value:
                break
            items.append((key, value))

        if items:
            sections.append(
                ParagraphSection(
                    doc_no=doc_no,
                    category=category,
                    header_index=index,
                    context=context,
                    items=items,
                )
            )
    return sections


def section_to_record(section: ParagraphSection, display_key: str) -> DocRecord:
    """把一个段落小节转成 DocRecord。

    Args:
        section: 段落小节。
        display_key: 展示用产品标识。

    Returns:
        DocRecord（含未识别键清单）。
    """
    record = DocRecord(
        category=section.category,
        display_key=display_key,
        origin="doc%d 段落小节@%d" % (section.doc_no, section.header_index),
    )
    conflicts: List[dict] = []
    for key, value in section.items:
        label: Optional[str] = PARAGRAPH_LABEL_ALIASES.get(normalize_key(key))
        if label is None:
            record.unmapped.append((key, value))
            continue
        if is_empty_value(value):
            continue
        record.put(
            label,
            SpecValue(
                value=value,
                unit_hint="",
                origin="doc%d 段落@%d 「%s」" % (section.doc_no, section.header_index, key),
                priority=PRIORITY_DETAIL,
            ),
            conflicts,
        )
    return record


# --------------------------------------------------------------------------- #
# 各文档解析入口
# --------------------------------------------------------------------------- #


def parse_doc1(index: DocIndex, resin_models: Iterable[str], unmapped_columns: List[dict]) -> None:
    """解析 doc1（功能性树脂）。

    - ``col_count == 3`` 且表头为 ``项目/单位/规格`` 的中文明细表 -> 该产品的标准规格（最高优先级）。
    - 其余多列汇总表 -> 每行一款变体（次优先级）。

    Args:
        index: 全局索引。
        resin_models: 数据库里已知的树脂归一化型号集合，用于绑定明细表。
        unmapped_columns: 未识别列收集器。
    """
    category: str = DOC_CATEGORY[1]
    blocks: List[dict] = load_doc(1)
    known_models = set(resin_models)

    for block_index, block in enumerate(blocks):
        if block.get("type") != "table":
            continue
        table = block.get("table") or {}
        rows: List[List[str]] = table_to_rows(table)
        if not rows:
            continue
        header: List[str] = [clean_value(cell) for cell in rows[0]]

        is_detail_table: bool = int(table.get("col_count") or 0) == 3 and header[:3] == ["项目", "单位", "规格"]
        if is_detail_table:
            model_raw: Optional[str] = _bind_detail_table_model(blocks, block_index, known_models)
            if model_raw is None:
                index.parse_notes.append(
                    "[未绑定] doc1 表@%d 是 3 列明细表，但向上找不到库中已知的树脂型号，已跳过" % block_index
                )
                continue
            model_norm: str = normalize_model(model_raw)
            index.detail_table_bindings.append(
                {"table_index": block_index, "model": model_raw, "rows": len(rows) - 1}
            )
            record: DocRecord = index.ensure_record(
                category=category,
                family="",
                model=model_norm,
                display_key=model_raw,
                origin="doc1 明细表@%d" % block_index,
            )
            for row in rows[1:]:
                item_raw: str = clean_value(row[0] if len(row) > 0 else "")
                unit_raw: str = clean_value(row[1] if len(row) > 1 else "")
                value_raw: str = clean_value(row[2] if len(row) > 2 else "")
                if not item_raw or is_empty_value(value_raw):
                    continue
                label: Optional[str] = TABLE_COLUMN_ALIASES.get(normalize_key(item_raw))
                if label is None:
                    record.unmapped.append((item_raw, value_raw))
                    continue
                record.put(
                    label,
                    SpecValue(
                        value=value_raw,
                        unit_hint="" if is_empty_value(unit_raw) else unit_raw,
                        origin="doc1 明细表@%d 行「%s」" % (block_index, item_raw),
                        priority=PRIORITY_DETAIL,
                    ),
                    index.conflicts,
                )
            continue

        # 英文孪生表跳过（内容与中文表一致，中文表为准）
        if _looks_english_header(header):
            continue
        ingest_summary_table(
            index=index,
            category=category,
            family="",
            rows=rows,
            origin_prefix="doc1 表@%d" % block_index,
            priority=PRIORITY_TABLE_1,
            unmapped_columns=unmapped_columns,
        )


def _bind_detail_table_model(blocks: List[dict], table_index: int, known_models: set) -> Optional[str]:
    """向上回溯，把 3 列明细表绑定到某个已知产品型号。

    Args:
        blocks: 文档块列表。
        table_index: 表格块下标。
        known_models: 数据库中该品类的归一化型号集合。

    Returns:
        型号原文，找不到返回 None。
    """
    cursor: int = table_index - 1
    while cursor >= 0 and table_index - cursor <= 60:
        text: str = paragraph_text(blocks[cursor])
        if text:
            for token in MODEL_TOKEN_RE.findall(text):
                if normalize_model(token) in known_models:
                    return token
        cursor -= 1
    return None


def _looks_english_header(header: Sequence[str]) -> bool:
    """判断表头是否为英文孪生表。

    Args:
        header: 表头文本序列。

    Returns:
        是英文孪生表则 True。
    """
    joined: str = " ".join(header)
    if not joined.strip():
        return False
    has_cjk: bool = bool(re.search(r"[\u4e00-\u9fff]", joined))
    return not has_cjk


def parse_doc3(index: DocIndex, unmapped_columns: List[dict]) -> List[ParagraphSection]:
    """解析 doc3（环氧稀释剂）：3 张中文汇总表 + 11 个段落小节。

    Args:
        index: 全局索引。
        unmapped_columns: 未识别列收集器。

    Returns:
        段落小节列表。
    """
    category: str = DOC_CATEGORY[3]
    blocks: List[dict] = load_doc(3)

    table_priorities: List[int] = [PRIORITY_TABLE_1, PRIORITY_TABLE_2, PRIORITY_TABLE_3]
    chinese_table_seq: int = 0
    for block_index, block in enumerate(blocks):
        if block.get("type") != "table":
            continue
        rows: List[List[str]] = table_to_rows(block.get("table") or {})
        if not rows:
            continue
        header: List[str] = [clean_value(cell) for cell in rows[0]]
        if _looks_english_header(header):
            continue
        priority: int = table_priorities[min(chinese_table_seq, len(table_priorities) - 1)]
        chinese_table_seq += 1
        ingest_summary_table(
            index=index,
            category=category,
            family="",
            rows=rows,
            origin_prefix="doc3 表@%d" % block_index,
            priority=priority,
            unmapped_columns=unmapped_columns,
        )

    return extract_paragraph_sections(blocks, doc_no=3, category=category)


def parse_doc5(index: DocIndex, unmapped_columns: List[dict]) -> None:
    """解析 doc5（固化剂）：3 张按族划分的汇总表。

    表格顺序即族顺序：聚醚胺 / 酚醛胺 / 脂环胺。``CAHM####`` 产品对应脂环胺表。

    Args:
        index: 全局索引。
        unmapped_columns: 未识别列收集器。
    """
    category: str = DOC_CATEGORY[5]
    blocks: List[dict] = load_doc(5)
    families: Tuple[str, ...] = CURING_FAMILY_LOOKUP_ORDER

    table_seq: int = 0
    for block_index, block in enumerate(blocks):
        if block.get("type") != "table":
            continue
        rows: List[List[str]] = table_to_rows(block.get("table") or {})
        if not rows:
            continue
        if table_seq >= len(families):
            index.parse_notes.append("[提示] doc5 表@%d 超出已知的 3 个固化剂族，已跳过" % block_index)
            break
        family: str = families[table_seq]
        table_seq += 1
        ingest_summary_table(
            index=index,
            category=category,
            family=family,
            rows=rows,
            origin_prefix="doc5 表@%d(%s)" % (block_index, family),
            priority=PRIORITY_DETAIL,
            unmapped_columns=unmapped_columns,
        )


def parse_doc2() -> List[ParagraphSection]:
    """解析 doc2（催化剂与助剂）：无表格，全部为段落小节。

    Returns:
        段落小节列表。
    """
    return extract_paragraph_sections(load_doc(2), doc_no=2, category=DOC_CATEGORY[2])


def parse_doc4() -> List[ParagraphSection]:
    """解析 doc4（胺类产品）：无表格，全部为段落小节。

    Returns:
        段落小节列表。
    """
    return extract_paragraph_sections(load_doc(4), doc_no=4, category=DOC_CATEGORY[4])


# --------------------------------------------------------------------------- #
# 产品 -> 文档 匹配
# --------------------------------------------------------------------------- #


def derive_product_model(name: str) -> str:
    """从产品名中抽出归一化型号。

    Args:
        name: 数据库产品名，如 ``"聚醚胺HM230"`` / ``"HM-207"``。

    Returns:
        归一化型号；无型号（纯化学名产品）返回 ""。
    """
    match = MODEL_TOKEN_RE.search(name)
    return normalize_model(match.group(0)) if match else ""


def derive_name_tokens(name: str) -> List[str]:
    """从产品名派生用于段落匹配的标识 token（按区分度从高到低）。

    Args:
        name: 数据库产品名。

    Returns:
        token 列表。

    Examples:
        >>> derive_name_tokens("4,4'-二氨基二环己基甲烷(HMDA)")
        ["4,4'-二氨基二环己基甲烷", 'HMDA']
    """
    tokens: List[str] = []
    paren = re.search(r"[（(]([^（）()]+)[）)]", name)
    base: str = re.sub(r"[（(][^（）()]*[）)]", "", name).strip()
    if base:
        tokens.append(base)
    if paren:
        inner = paren.group(1).strip()
        if inner:
            tokens.append(inner)
    if not tokens:
        tokens.append(name.strip())
    # 长 token 更有区分度，优先匹配
    tokens.sort(key=len, reverse=True)
    return tokens


def resolve_curing_lookup(name: str) -> Tuple[Tuple[str, ...], str]:
    """给固化剂产品决定「查哪些族 / 用什么型号」。

    Args:
        name: 产品名，如 ``"CAHM6611"`` / ``"HM6610"``。

    Returns:
        ``(候选族元组, 归一化型号)``。
    """
    if name.upper().startswith("CAHM"):
        return (CURING_FAMILY_CYCLOALIPHATIC,), normalize_model("HM" + name[4:])
    return CURING_FAMILY_LOOKUP_ORDER, normalize_model(name)


def match_sections_to_products(
    sections: Sequence[ParagraphSection],
    products: Sequence[dict],
    category: str,
) -> Tuple[Dict[str, DocRecord], List[dict]]:
    """把段落小节匹配到产品。

    对每个小节，用「产品标识 token 出现在小节上下文里」来判定归属，
    命中多个时取最长 token 的产品（区分度最高）。

    Args:
        sections: 该品类的段落小节。
        products: 该品类的产品列表。
        category: 品类名。

    Returns:
        ``(产品名 -> DocRecord, 绑定明细列表)``。
    """
    candidates: List[Tuple[str, List[str]]] = []
    for product in products:
        name: str = product["name"]
        tokens: List[str] = []
        model_match = MODEL_TOKEN_RE.search(name)
        if model_match:
            tokens.append(model_match.group(0))
        tokens.extend(derive_name_tokens(name))
        # 去重且保序
        seen: set = set()
        unique_tokens: List[str] = []
        for token in tokens:
            if token and token not in seen:
                seen.add(token)
                unique_tokens.append(token)
        candidates.append((name, unique_tokens))

    result: Dict[str, DocRecord] = {}
    bindings: List[dict] = []
    for section in sections:
        best_name: Optional[str] = None
        best_token: str = ""
        best_pos: int = -1  # 上下文中离「技术指标」标题最近（出现位置最靠后）的标识位置
        for name, tokens in candidates:
            for token in tokens:
                pattern = re.escape(token)
                if re.search(r"HM-?[A-Za-z]*\d", token):
                    pattern += r"(?![0-9])"
                # 取该 token 在上下文中的「最后一次出现」位置：上下文按距标题由远及近拼接，
                # 故越靠后（位置越大）离标题越近。这样可避免被上一款产品的尾部/应用说明里的
                # 同名型号干扰（见 doc4 聚醚胺 HM5000/HM600 串扰问题）。
                last_pos: int = -1
                for mt in re.finditer(pattern, section.context):
                    last_pos = mt.start()
                if last_pos > best_pos:
                    best_pos = last_pos
                    best_name = name
                    best_token = token
        if best_name is None:
            bindings.append(
                {
                    "category": category,
                    "section": "doc%d@%d" % (section.doc_no, section.header_index),
                    "product": None,
                    "reason": "上下文中找不到任何库内产品标识",
                    "context_head": section.context.splitlines()[-1][:60] if section.context else "",
                }
            )
            continue
        if best_name in result:
            bindings.append(
                {
                    "category": category,
                    "section": "doc%d@%d" % (section.doc_no, section.header_index),
                    "product": best_name,
                    "reason": "重复小节，已保留首个",
                }
            )
            continue
        result[best_name] = section_to_record(section, best_name)
        bindings.append(
            {
                "category": category,
                "section": "doc%d@%d" % (section.doc_no, section.header_index),
                "product": best_name,
                "matched_token": best_token,
                "spec_lines": len(section.items),
            }
        )
    return result, bindings


# --------------------------------------------------------------------------- #
# 回填计划
# --------------------------------------------------------------------------- #


@dataclass
class ChangeEntry:
    """一条规格变更记录。"""

    product: str
    category: str
    label: str
    action: str          # filled | promoted | added
    old_value: str
    new_value: str
    unit: str
    origin: str
    note: str = ""


@dataclass
class FillPlan:
    """全量回填计划与报告数据。"""

    new_specs_by_product: Dict[str, List[dict]] = field(default_factory=dict)
    changes: List[ChangeEntry] = field(default_factory=list)
    unmatched_products: List[dict] = field(default_factory=list)
    remaining_best_effort: List[dict] = field(default_factory=list)
    doc_values_without_label: List[dict] = field(default_factory=list)
    original_mismatches: List[dict] = field(default_factory=list)
    needs_review: List[dict] = field(default_factory=list)


def build_unit_lookup(products: Sequence[dict]) -> Dict[Tuple[str, str], str]:
    """统计 (品类, 标签) 的常用单位，供新增标签时复用。

    Args:
        products: 全部产品。

    Returns:
        ``(category, label) -> unit`` 映射。
    """
    counters: Dict[Tuple[str, str], Counter] = defaultdict(Counter)
    for product in products:
        for spec in json.loads(product["specs_json"]):
            unit: str = spec.get("unit") or ""
            if unit:
                counters[(product["category"], spec.get("label") or "")][unit] += 1
    return {key: counter.most_common(1)[0][0] for key, counter in counters.items()}


def build_category_vocabulary(products: Sequence[dict]) -> Dict[str, set]:
    """统计每个品类已存在的规格标签集合（新增标签时不越界）。

    Args:
        products: 全部产品。

    Returns:
        ``category -> {label, ...}``。
    """
    vocabulary: Dict[str, set] = defaultdict(set)
    for product in products:
        for spec in json.loads(product["specs_json"]):
            label = spec.get("label")
            if label:
                vocabulary[product["category"]].add(label)
    return vocabulary


def build_plan(
    products: Sequence[dict],
    index: DocIndex,
    section_records: Dict[str, Dict[str, DocRecord]],
    fill_empty: bool,
    add_missing_labels: bool,
) -> FillPlan:
    """生成回填计划（不写盘）。

    Args:
        products: 全部产品（原始顺序）。
        index: 文档索引。
        section_records: ``category -> {产品名: DocRecord}``（段落型来源）。
        fill_empty: 对 specs 为空的产品是否按文档补齐规格。
        add_missing_labels: 对已有 specs 的产品是否追加文档中多出来的标签。

    Returns:
        FillPlan 实例。
    """
    plan = FillPlan()
    unit_lookup: Dict[Tuple[str, str], str] = build_unit_lookup(products)
    vocabulary: Dict[str, set] = build_category_vocabulary(products)

    for product in products:
        name: str = product["name"]
        category: str = product["category"]
        specs: List[dict] = json.loads(product["specs_json"])

        record: Optional[DocRecord] = section_records.get(category, {}).get(name)
        source_kind: str = "段落小节"
        if record is None:
            source_kind = "汇总表/明细表"
            if category == DOC_CATEGORY[5]:
                families, model = resolve_curing_lookup(name)
            else:
                families, model = ("",), derive_product_model(name)
            if model:
                for family in families:
                    record = index.record_for(category, family, model)
                    if record is not None:
                        break

        if record is None:
            plan.unmatched_products.append(
                {
                    "product": name,
                    "category": category,
                    "spec_count": len(specs),
                    "reason": "文档中找不到该产品（型号/名称在 doc 里不存在）",
                }
            )
            for spec in specs:
                if spec.get("source") == "best-effort":
                    plan.remaining_best_effort.append(
                        {
                            "product": name,
                            "category": category,
                            "label": spec.get("label"),
                            "reason": "产品未匹配到文档小节/表格行",
                        }
                    )
            continue

        used_labels: set = set()
        new_specs: List[dict] = []
        touched: bool = False

        for spec in specs:
            label: str = spec.get("label") or ""
            doc_value: Optional[SpecValue] = record.values.get(label)

            if spec.get("source") == "original":
                if doc_value is not None and doc_value.value != (spec.get("value") or ""):
                    plan.original_mismatches.append(
                        {
                            "product": name,
                            "category": category,
                            "label": label,
                            "db_value": spec.get("value"),
                            "doc_value": doc_value.value,
                            "origin": doc_value.origin,
                        }
                    )
                used_labels.add(label)
                new_specs.append(spec)
                continue

            if doc_value is None:
                plan.remaining_best_effort.append(
                    {
                        "product": name,
                        "category": category,
                        "label": label,
                        "reason": "文档 %s 中无该标签对应字段" % record.origin,
                    }
                )
                used_labels.add(label)
                new_specs.append(spec)
                continue

            old_value: str = spec.get("value") or ""
            unit: str = spec.get("unit") or ""
            if not unit:
                unit = doc_value.unit_hint or unit_lookup.get((category, label), "")

            updated = OrderedDict()
            updated["label"] = label
            updated["unit"] = unit
            updated["value"] = doc_value.value
            updated["source"] = "original"
            updated["pending_verification"] = False

            plan.changes.append(
                ChangeEntry(
                    product=name,
                    category=category,
                    label=label,
                    action="promoted" if old_value == doc_value.value else "filled",
                    old_value=old_value,
                    new_value=doc_value.value,
                    unit=unit,
                    origin=doc_value.origin,
                    note=doc_value.note,
                )
            )
            if doc_value.note:
                plan.needs_review.append(
                    {
                        "product": name,
                        "label": label,
                        "value": doc_value.value,
                        "note": doc_value.note,
                        "origin": doc_value.origin,
                    }
                )
            used_labels.add(label)
            new_specs.append(updated)
            touched = True

        allow_append: bool = add_missing_labels or (fill_empty and not specs)
        for label, doc_value in record.values.items():
            if label in used_labels:
                continue
            if label not in vocabulary.get(category, set()):
                plan.doc_values_without_label.append(
                    {
                        "product": name,
                        "category": category,
                        "label": label,
                        "value": doc_value.value,
                        "origin": doc_value.origin,
                        "reason": "标签不在该品类已有词表内，未写入",
                    }
                )
                continue
            if not allow_append:
                plan.doc_values_without_label.append(
                    {
                        "product": name,
                        "category": category,
                        "label": label,
                        "value": doc_value.value,
                        "origin": doc_value.origin,
                        "reason": "库中该产品无此标签；未启用 --add-missing-labels，未写入",
                    }
                )
                continue

            unit = doc_value.unit_hint or unit_lookup.get((category, label), "")
            appended = OrderedDict()
            appended["label"] = label
            appended["unit"] = unit
            appended["value"] = doc_value.value
            appended["source"] = "original"
            appended["pending_verification"] = False
            new_specs.append(appended)
            plan.changes.append(
                ChangeEntry(
                    product=name,
                    category=category,
                    label=label,
                    action="added",
                    old_value="",
                    new_value=doc_value.value,
                    unit=unit,
                    origin=doc_value.origin,
                    note=doc_value.note,
                )
            )
            touched = True

        for raw_key, raw_value in record.unmapped:
            plan.doc_values_without_label.append(
                {
                    "product": name,
                    "category": category,
                    "label": "(未识别键) %s" % raw_key,
                    "value": raw_value,
                    "origin": record.origin,
                    "reason": "文档键未在别名表中登记",
                }
            )

        if touched:
            plan.new_specs_by_product[name] = new_specs

    return plan


# --------------------------------------------------------------------------- #
# 写盘
# --------------------------------------------------------------------------- #


def dump_specs(specs: List[dict]) -> str:
    """按仓库既有风格序列化 specs（紧凑分隔符、不转义中文）。

    Args:
        specs: 规格列表。

    Returns:
        JSON 字符串。
    """
    return json.dumps(specs, ensure_ascii=False, separators=(",", ":"))


def dump_products(products: Sequence[dict]) -> str:
    """按仓库既有风格序列化产品数组（2 空格缩进 + 末尾换行）。

    Args:
        products: 产品列表。

    Returns:
        JSON 文本。
    """
    return json.dumps(list(products), ensure_ascii=False, indent=2) + "\n"


def backup_file(path: str, timestamp: str) -> Optional[str]:
    """备份单个文件。

    Args:
        path: 原文件路径。
        timestamp: 备份时间戳。

    Returns:
        备份文件路径；原文件不存在时返回 None。
    """
    if not os.path.exists(path):
        return None
    backup_path: str = "%s.%s-%s" % (path, BACKUP_SUFFIX, timestamp)
    shutil.copy2(path, backup_path)
    return backup_path


def apply_to_products(products: List[dict], plan: FillPlan) -> None:
    """把计划写进内存中的产品对象（同步 ``specs`` 与 ``specs_json``）。

    Args:
        products: 产品列表（原地修改）。
        plan: 回填计划。
    """
    for product in products:
        new_specs = plan.new_specs_by_product.get(product["name"])
        if new_specs is None:
            continue
        plain_specs: List[dict] = [dict(spec) for spec in new_specs]
        product["specs"] = plain_specs
        product["specs_json"] = dump_specs(plain_specs)


def write_sqlite(products: Sequence[dict]) -> int:
    """把 ``specs_json`` 同步进 site.db 的 products 表。

    Args:
        products: 产品列表。

    Returns:
        实际更新的行数。
    """
    connection = sqlite3.connect(SITE_DB_PATH)
    try:
        cursor = connection.cursor()
        updated: int = 0
        for product in products:
            cursor.execute(
                "UPDATE products SET specs_json = ? WHERE name = ? AND category = ?",
                (product["specs_json"], product["name"], product["category"]),
            )
            updated += cursor.rowcount
        connection.commit()
        return updated
    finally:
        connection.close()


# --------------------------------------------------------------------------- #
# 自检
# --------------------------------------------------------------------------- #


def verify_node_sqlite_readable() -> Tuple[bool, str]:
    """用 node:sqlite 重读 site.db，确认 Python 写入未破坏 node 端可读性。

    Returns:
        ``(是否通过, 说明)``。
    """
    script: str = (
        "const {DatabaseSync}=require('node:sqlite');"
        "const db=new DatabaseSync(process.argv[1]);"
        "const rows=db.prepare('select name, specs_json from products').all();"
        "let bad=0;"
        "for(const r of rows){try{JSON.parse(r.specs_json||'[]');}catch(e){bad++;}}"
        "console.log(JSON.stringify({rows:rows.length,bad}));"
        "db.close();"
    )
    try:
        completed = subprocess.run(
            ["node", "-e", script, SITE_DB_PATH],
            capture_output=True,
            text=True,
            timeout=60,
            cwd=ROOT_DIR,
        )
    except (OSError, subprocess.SubprocessError) as error:
        return False, "无法运行 node 校验: %s" % error
    if completed.returncode != 0:
        return False, "node 退出码 %d: %s" % (completed.returncode, completed.stderr.strip()[:400])
    payload_line: str = (completed.stdout or "").strip().splitlines()[-1] if completed.stdout.strip() else "{}"
    try:
        payload = json.loads(payload_line)
    except json.JSONDecodeError:
        return False, "node 输出无法解析: %r" % payload_line[:200]
    if payload.get("rows") != 120 or payload.get("bad"):
        return False, "node 读取异常: %s" % payload
    return True, "node:sqlite 读取 120 行，specs_json 全部可解析"


def run_self_check(plan: FillPlan) -> List[Tuple[bool, str]]:
    """写盘后重读文件与数据库执行断言。

    Args:
        plan: 回填计划（用于确定应被改动的产品/标签）。

    Returns:
        ``(是否通过, 描述)`` 列表。
    """
    results: List[Tuple[bool, str]] = []

    with open(PRODUCTS_FULL_PATH, "r", encoding="utf-8") as handle:
        full_products: List[dict] = json.load(handle)
    with open(PRODUCTS_SEED_PATH, "r", encoding="utf-8") as handle:
        seed_products: List[dict] = json.load(handle)
    by_name: Dict[str, dict] = {item["name"]: item for item in full_products}

    results.append((len(full_products) == 120, "products_full.json 仍为 120 款产品（实际 %d）" % len(full_products)))
    results.append((full_products == seed_products, "products_full.json 与 products_seed.json 内容一致"))

    mismatch_inner: List[str] = [
        item["name"] for item in full_products if json.loads(item["specs_json"]) != item["specs"]
    ]
    results.append((not mismatch_inner, "每款产品 specs 与 specs_json 同步（不一致: %s）" % (mismatch_inner or "无")))

    changed_labels: Dict[str, set] = defaultdict(set)
    for change in plan.changes:
        changed_labels[change.product].add(change.label)
    still_pending: List[str] = []
    for product_name, labels in changed_labels.items():
        specs = json.loads(by_name[product_name]["specs_json"])
        for spec in specs:
            if spec.get("label") in labels:
                if spec.get("source") != "original" or spec.get("pending_verification") is True:
                    still_pending.append("%s/%s" % (product_name, spec.get("label")))
    results.append(
        (not still_pending, "被回填的标签均为 original 且 pending_verification=false（异常: %s）" % (still_pending or "无"))
    )

    connection = sqlite3.connect(SITE_DB_PATH)
    try:
        db_rows = dict(connection.execute("SELECT name, specs_json FROM products").fetchall())
    finally:
        connection.close()
    db_mismatch: List[str] = [
        item["name"] for item in full_products if db_rows.get(item["name"]) != item["specs_json"]
    ]
    results.append((not db_mismatch, "site.db 的 specs_json 与 JSON 完全一致（不一致: %s）" % (db_mismatch or "无")))

    node_ok, node_message = verify_node_sqlite_readable()
    results.append((node_ok, node_message))

    results.extend(spot_check_against_docs(by_name, db_rows))
    return results


def spot_check_against_docs(
    by_name: Dict[str, dict], db_rows: Dict[str, str]
) -> List[Tuple[bool, str]]:
    """独立重解析文档，抽查 3 款封面产品的数值是否与原文逐字一致。

    该函数刻意不复用上面的映射逻辑，走直接定位的独立路径，避免自证其说。

    Args:
        by_name: 产品名 -> 产品对象（来自落盘后的 JSON）。
        db_rows: 产品名 -> specs_json（来自落盘后的 site.db）。

    Returns:
        ``(是否通过, 描述)`` 列表。
    """
    results: List[Tuple[bool, str]] = []

    def value_map(product_name: str) -> Dict[str, dict]:
        return {spec["label"]: spec for spec in json.loads(by_name[product_name]["specs_json"])}

    def check(product_name: str, expected: Dict[str, str], source_desc: str) -> None:
        actual = value_map(product_name)
        problems: List[str] = []
        for label, expected_value in expected.items():
            spec = actual.get(label)
            if spec is None:
                problems.append("缺标签 %s" % label)
            elif spec.get("value") != expected_value:
                problems.append("%s: 库=%r 文档=%r" % (label, spec.get("value"), expected_value))
            elif spec.get("source") != "original":
                problems.append("%s source=%r" % (label, spec.get("source")))
        if db_rows.get(product_name) != by_name[product_name]["specs_json"]:
            problems.append("site.db 与 JSON 不一致")
        results.append(
            (
                not problems,
                "抽查 %s（%s）逐字一致%s" % (product_name, source_desc, "" if not problems else "：" + "; ".join(problems)),
            )
        )

    # --- HM128：doc1 第一张「项目/单位/规格」中文明细表 ---
    blocks1: List[dict] = load_doc(1)
    hm128_expected: Dict[str, str] = {}
    for block in blocks1:
        if block.get("type") != "table":
            continue
        rows = table_to_rows(block.get("table") or {})
        if not rows or [clean_value(c) for c in rows[0][:3]] != ["项目", "单位", "规格"]:
            continue
        for row in rows[1:]:
            label_raw = clean_value(row[0])
            label = TABLE_COLUMN_ALIASES.get(normalize_key(label_raw))
            if label:
                hm128_expected[label] = clean_value(row[2])
        break
    check("HM128", hm128_expected, "doc1 3列明细表")

    # --- HM501：doc3 含「纯度（%）」列的中文汇总表 ---
    blocks3: List[dict] = load_doc(3)
    hm501_expected: Dict[str, str] = {}
    for block in blocks3:
        if block.get("type") != "table":
            continue
        rows = table_to_rows(block.get("table") or {})
        if not rows:
            continue
        header = [clean_value(c) for c in rows[0]]
        if "纯度（%）" not in header or "HM型号" not in header:
            continue
        for row in rows[1:]:
            if clean_value(row[0]) != "HM501":
                continue
            for col_index, head in enumerate(header):
                label = TABLE_COLUMN_ALIASES.get(normalize_key(head))
                if label and col_index > 0:
                    hm501_expected[label] = clean_value(row[col_index])
            break
        if hm501_expected:
            break
    check("HM501", hm501_expected, "doc3 汇总表(纯度列)")

    # --- HM6610：doc5 第一张固化剂表（聚醚胺族） ---
    blocks5: List[dict] = load_doc(5)
    hm6610_expected: Dict[str, str] = {}
    for block in blocks5:
        if block.get("type") != "table":
            continue
        rows = table_to_rows(block.get("table") or {})
        if not rows:
            continue
        header = [clean_value(c) for c in rows[0]]
        if not header or header[0] != "Type":
            continue
        for row in rows[1:]:
            if clean_value(row[0]) != "HM6610":
                continue
            for col_index, head in enumerate(header):
                label = TABLE_COLUMN_ALIASES.get(normalize_key(head))
                if label and col_index > 0:
                    hm6610_expected[label] = clean_value(row[col_index])
            break
        if hm6610_expected:
            break
    check("HM6610", hm6610_expected, "doc5 聚醚胺固化剂表")

    return results


# --------------------------------------------------------------------------- #
# 报告
# --------------------------------------------------------------------------- #


def print_report(
    products: Sequence[dict],
    plan: FillPlan,
    index: DocIndex,
    section_bindings: List[dict],
    unmapped_columns: List[dict],
    dry_run: bool,
    fill_empty: bool,
    add_missing_labels: bool,
) -> None:
    """把回填报告打印到 stdout。

    Args:
        products: 全部产品（回填前）。
        plan: 回填计划。
        index: 文档索引。
        section_bindings: 段落小节绑定明细。
        unmapped_columns: 未识别列清单。
        dry_run: 是否为演练模式。
        fill_empty: 是否补齐空 specs。
        add_missing_labels: 是否追加多余标签。
    """
    line = "=" * 78
    print(line)
    print("规格真值回填报告  fill_specs_from_docs.py    模式：%s" % ("DRY-RUN（不写盘）" if dry_run else "写盘"))
    print("选项：fill-empty=%s  add-missing-labels=%s" % (fill_empty, add_missing_labels))
    print(line)

    total_spec_entries: int = sum(len(json.loads(p["specs_json"])) for p in products)
    best_effort_before: int = sum(
        1 for p in products for s in json.loads(p["specs_json"]) if s.get("source") == "best-effort"
    )
    original_before: int = total_spec_entries - best_effort_before

    filled = [c for c in plan.changes if c.action == "filled"]
    promoted = [c for c in plan.changes if c.action == "promoted"]
    added = [c for c in plan.changes if c.action == "added"]
    touched_products = sorted({c.product for c in plan.changes})

    print("\n【1】总览")
    print("  产品总数                          : %d" % len(products))
    print("  回填前规格条目总数                : %d（best-effort %d / original %d）"
          % (total_spec_entries, best_effort_before, original_before))
    print("  至少填了 1 条 original 的产品数   : %d" % len(touched_products))
    print("  置为 original 的标签数            : %d" % len(plan.changes))
    print("      ├─ 数值被替换（filled）       : %d" % len(filled))
    print("      ├─ 数值原本已一致（promoted） : %d" % len(promoted))
    print("      └─ 新增标签（added）          : %d" % len(added))
    print("  仍为 best-effort 的标签数         : %d" % len(plan.remaining_best_effort))
    print("  未匹配到文档的产品数              : %d" % len(plan.unmatched_products))

    print("\n【2】文档解析摘要")
    doc_record_counts: Counter = Counter()
    for (category, family, _model) in index.by_model:
        doc_record_counts[(category, family)] += 1
    for (category, family), count in sorted(doc_record_counts.items()):
        print("  表格型记录 %-10s %-6s : %d 款" % (category, family or "-", count))
    for category, sections in sorted(index.sections_by_category.items()):
        print("  段落型小节 %-10s        : %d 个" % (category, len(sections)))

    print("\n  doc1 3 列明细表绑定：")
    for binding in index.detail_table_bindings:
        print("    表@%-4d -> %-10s (%d 行规格)" % (binding["table_index"], binding["model"], binding["rows"]))

    print("\n  段落小节 -> 产品绑定：")
    for binding in section_bindings:
        if binding.get("product"):
            print("    %-12s -> %-24s (token=%s, %s 行)"
                  % (binding["section"], binding["product"], binding.get("matched_token", "-"),
                     binding.get("spec_lines", "-")))
        else:
            print("    %-12s -> [未绑定] %s | %s"
                  % (binding["section"], binding.get("reason", ""), binding.get("context_head", "")))

    if index.parse_notes:
        print("\n  解析提示：")
        for note in index.parse_notes:
            print("    %s" % note)

    if unmapped_columns:
        print("\n  未识别的表格列（未写入任何值）：")
        for item in unmapped_columns:
            print("    %s 第%d列 「%s」" % (item["origin"], item["column_index"], item["header"]))

    print("\n【3】逐产品变更明细")
    changes_by_product: Dict[str, List[ChangeEntry]] = defaultdict(list)
    for change in plan.changes:
        changes_by_product[change.product].append(change)
    order: Dict[str, int] = {p["name"]: i for i, p in enumerate(products)}
    category_of: Dict[str, str] = {p["name"]: p["category"] for p in products}
    current_category: str = ""
    for product_name in sorted(changes_by_product, key=lambda n: order.get(n, 1 << 30)):
        if category_of[product_name] != current_category:
            current_category = category_of[product_name]
            print("\n  ── %s ──" % current_category)
        print("  %s" % product_name)
        for change in changes_by_product[product_name]:
            if change.action == "added":
                detail = "＋新增  %-14s = %r" % (change.label, change.new_value)
            elif change.action == "promoted":
                detail = "  确认  %-14s = %r（值本就一致，仅升级为 original）" % (change.label, change.new_value)
            else:
                detail = "  改值  %-14s : %r -> %r" % (change.label, change.old_value, change.new_value)
            suffix = ("  [%s]" % change.note) if change.note else ""
            print("      %s%s" % (detail, suffix))

    print("\n【4】未匹配到文档的产品（%d 款，规格全部保持原样）" % len(plan.unmatched_products))
    for item in plan.unmatched_products:
        print("  %-10s %-24s 现有规格 %d 条 | %s"
              % (item["category"], item["product"], item["spec_count"], item["reason"]))

    print("\n【5】仍为 best-effort 的标签（%d 条）" % len(plan.remaining_best_effort))
    grouped: Dict[str, List[dict]] = defaultdict(list)
    for item in plan.remaining_best_effort:
        grouped[item["product"]].append(item)
    for product_name in sorted(grouped, key=lambda n: order.get(n, 1 << 30)):
        entries = grouped[product_name]
        labels = ", ".join(e["label"] for e in entries)
        print("  %-24s %-40s | %s" % (product_name, labels, entries[0]["reason"]))

    print("\n【6】文档中有值但未写入（%d 条）" % len(plan.doc_values_without_label))
    for item in plan.doc_values_without_label:
        print("  %-24s %-22s = %-28r | %s"
              % (item["product"], item["label"], item["value"][:28], item["reason"]))

    print("\n【7】需人工确认（%d 条）" % len(plan.needs_review))
    for item in plan.needs_review:
        print("  %-24s %-14s = %-24r | %s | %s"
              % (item["product"], item["label"], item["value"], item["note"], item["origin"]))

    print("\n【8】已是 original 但与文档原文不一致（%d 条，未改动，供人工复核）" % len(plan.original_mismatches))
    for item in plan.original_mismatches:
        print("  %-24s %-14s 库=%r" % (item["product"], item["label"], item["db_value"]))
        print("  %-24s %-14s 档=%r  (%s)" % ("", "", item["doc_value"], item["origin"]))

    print("\n【9】同一产品同一标签的文档内部冲突（%d 条，已按优先级取值）" % len(index.conflicts))
    for item in index.conflicts:
        print("  %-10s %-12s %-12s 取用=%r (%s)"
              % (item["category"], item["product_key"], item["label"], item["kept_value"], item["kept_origin"]))
        print("  %-10s %-12s %-12s 舍弃=%r (%s)"
              % ("", "", "", item["dropped_value"], item["dropped_origin"]))


# --------------------------------------------------------------------------- #
# 主流程
# --------------------------------------------------------------------------- #


def parse_arguments(argv: Optional[Sequence[str]] = None) -> argparse.Namespace:
    """解析命令行参数。

    Args:
        argv: 参数序列，默认取 ``sys.argv[1:]``。

    Returns:
        argparse.Namespace。
    """
    parser = argparse.ArgumentParser(
        description="用 Word 文档原文规格回填湖北鸿萌产品库（products_full.json / products_seed.json / site.db）",
    )
    parser.add_argument("--dry-run", action="store_true", help="只打印将要修改的内容，不写盘")
    parser.add_argument(
        "--no-fill-empty",
        dest="fill_empty",
        action="store_false",
        default=True,
        help="不为 specs 为空的产品按文档补齐规格（默认会补）",
    )
    parser.add_argument(
        "--add-missing-labels",
        action="store_true",
        help="对已有 specs 的产品，也追加文档里多出来的标签（默认不追加）",
    )
    parser.add_argument("--report-json", default="", help="同时把结构化报告写到指定 JSON 文件")
    return parser.parse_args(list(argv) if argv is not None else None)


def build_index(products: Sequence[dict]) -> Tuple[DocIndex, Dict[str, Dict[str, DocRecord]], List[dict], List[dict]]:
    """解析全部 5 份文档并建立索引。

    Args:
        products: 全部产品（用于绑定 doc1 明细表与段落小节）。

    Returns:
        ``(索引, 段落记录表, 段落绑定明细, 未识别列清单)``。
    """
    index = DocIndex()
    unmapped_columns: List[dict] = []

    products_by_category: Dict[str, List[dict]] = defaultdict(list)
    for product in products:
        products_by_category[product["category"]].append(product)

    resin_models = {derive_product_model(p["name"]) for p in products_by_category[DOC_CATEGORY[1]]}
    resin_models.discard("")

    parse_doc1(index, resin_models, unmapped_columns)
    doc3_sections = parse_doc3(index, unmapped_columns)
    parse_doc5(index, unmapped_columns)
    doc2_sections = parse_doc2()
    doc4_sections = parse_doc4()

    index.sections_by_category[DOC_CATEGORY[3]].extend(doc3_sections)
    index.sections_by_category[DOC_CATEGORY[2]].extend(doc2_sections)
    index.sections_by_category[DOC_CATEGORY[4]].extend(doc4_sections)

    section_records: Dict[str, Dict[str, DocRecord]] = {}
    section_bindings: List[dict] = []
    for category, sections in index.sections_by_category.items():
        records, bindings = match_sections_to_products(sections, products_by_category[category], category)
        section_records[category] = records
        section_bindings.extend(bindings)

    return index, section_records, section_bindings, unmapped_columns


def main(argv: Optional[Sequence[str]] = None) -> int:
    """脚本入口。

    Args:
        argv: 命令行参数。

    Returns:
        进程退出码（0 成功，1 自检失败）。
    """
    args = parse_arguments(argv)

    for required in (PRODUCTS_FULL_PATH, SITE_DB_PATH):
        if not os.path.exists(required):
            print("[致命] 找不到 %s" % required, file=sys.stderr)
            return 2

    with open(PRODUCTS_FULL_PATH, "r", encoding="utf-8") as handle:
        products: List[dict] = json.load(handle)

    seed_exists: bool = os.path.exists(PRODUCTS_SEED_PATH)
    seed_in_sync: bool = False
    if seed_exists:
        with open(PRODUCTS_SEED_PATH, "r", encoding="utf-8") as handle:
            seed_products: List[dict] = json.load(handle)
        seed_in_sync = seed_products == products

    index, section_records, section_bindings, unmapped_columns = build_index(products)
    plan = build_plan(
        products=products,
        index=index,
        section_records=section_records,
        fill_empty=args.fill_empty,
        add_missing_labels=args.add_missing_labels,
    )

    print_report(
        products=products,
        plan=plan,
        index=index,
        section_bindings=section_bindings,
        unmapped_columns=unmapped_columns,
        dry_run=args.dry_run,
        fill_empty=args.fill_empty,
        add_missing_labels=args.add_missing_labels,
    )

    print("\n【10】写盘")
    print("  products_seed.json 存在: %s；与 products_full.json 回填前一致: %s"
          % (seed_exists, seed_in_sync))

    if args.dry_run:
        print("  DRY-RUN：未修改任何文件。")
        _maybe_write_report_json(args.report_json, plan, index, section_bindings, unmapped_columns, [])
        return 0

    timestamp: str = str(int(time.time()))
    for path in (PRODUCTS_FULL_PATH, PRODUCTS_SEED_PATH, SITE_DB_PATH):
        backup_path = backup_file(path, timestamp)
        print("  备份 %s -> %s" % (os.path.basename(path), os.path.basename(backup_path) if backup_path else "(跳过，文件不存在)"))

    apply_to_products(products, plan)

    with open(PRODUCTS_FULL_PATH, "w", encoding="utf-8") as handle:
        handle.write(dump_products(products))
    print("  已写入 %s" % PRODUCTS_FULL_PATH)

    if seed_exists:
        if seed_in_sync:
            with open(PRODUCTS_SEED_PATH, "w", encoding="utf-8") as handle:
                handle.write(dump_products(products))
            print("  已同步 %s" % PRODUCTS_SEED_PATH)
        else:
            print("  [警告] products_seed.json 回填前与 products_full.json 不一致，已跳过同步以免覆盖差异")

    updated_rows: int = write_sqlite(products)
    print("  site.db products 表更新 %d 行" % updated_rows)

    print("\n【11】自检")
    results = run_self_check(plan)
    all_passed: bool = True
    for passed, message in results:
        print("  [%s] %s" % ("PASS" if passed else "FAIL", message))
        all_passed = all_passed and passed

    _maybe_write_report_json(args.report_json, plan, index, section_bindings, unmapped_columns, results)

    print("\n结论：%s" % ("全部自检通过，回填完成。" if all_passed else "存在自检失败项，请查看上方 FAIL 条目。"))
    return 0 if all_passed else 1


def _maybe_write_report_json(
    path: str,
    plan: FillPlan,
    index: DocIndex,
    section_bindings: List[dict],
    unmapped_columns: List[dict],
    self_check: List[Tuple[bool, str]],
) -> None:
    """按需把结构化报告写成 JSON 文件。

    Args:
        path: 目标路径，空串表示不写。
        plan: 回填计划。
        index: 文档索引。
        section_bindings: 段落绑定明细。
        unmapped_columns: 未识别列。
        self_check: 自检结果。
    """
    if not path:
        return
    payload = {
        "generated_at": time.strftime("%Y-%m-%dT%H:%M:%S"),
        "changes": [vars(change) for change in plan.changes],
        "unmatched_products": plan.unmatched_products,
        "remaining_best_effort": plan.remaining_best_effort,
        "doc_values_without_label": plan.doc_values_without_label,
        "original_mismatches": plan.original_mismatches,
        "needs_review": plan.needs_review,
        "doc_conflicts": index.conflicts,
        "detail_table_bindings": index.detail_table_bindings,
        "section_bindings": section_bindings,
        "unmapped_columns": unmapped_columns,
        "parse_notes": index.parse_notes,
        "self_check": [{"passed": ok, "message": msg} for ok, msg in self_check],
    }
    directory: str = os.path.dirname(os.path.abspath(path))
    if directory:
        os.makedirs(directory, exist_ok=True)
    with open(path, "w", encoding="utf-8") as handle:
        json.dump(payload, handle, ensure_ascii=False, indent=2)
    print("  结构化报告已写入 %s" % path)


if __name__ == "__main__":
    sys.exit(main())
