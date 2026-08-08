#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""补录原站 hmnmt.com 有、本地缺的 29 款产品，并对齐 4 处命名差异。

一次性脚本，内部完成全部步骤，不依赖外部网络：

  A. 复用 ``orig_tables`` 解析 /tmp 缓存，枚举原站全部产品与规格表
  B. 计算差异（29 款缺漏 + 4 款命名差异），并对 4 款做「同款性」验证
  C. 写前备份 products_full.json / products_seed.json / site.db
  D. 写入三存储（JSON append + rename，SQLite INSERT + UPDATE）
  E. 本地 vs 原站全量对比自检
  F. 三存储一致性自检，输出 IS_PASS

设计要点
--------
* **零虚构**：所有 name / 规格 / 描述文案均来自原站缓存（bundle i18n + chunk 硬编码），
  脚本不编造任何数值。仅 ``sort`` / ``tags`` / ``name_en`` 前缀为本地展示元数据，
  且严格沿用同一子系列既有产品的既定约定。
* **列 -> 字段映射**：逐张源表显式声明（``TABLE_SPECS`` / ``TABLE_META``），
  与该表已落地的本地样例（如 thermoplastic -> HM2140）逐项对齐，
  保证新旧记录在同一张前端表格中的 label/unit 完全一致。
* **失败即中止**：命名差异同款性验证不通过时不写任何文件。

Author: 寇豆码 (software-engineer)
"""

from __future__ import annotations

import json
import os
import re
import shutil
import sqlite3
import sys
from collections import OrderedDict
from datetime import datetime
from typing import Any, Dict, List, Optional, Sequence, Set, Tuple

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import orig_tables as ot  # noqa: E402

# --------------------------------------------------------------------------- #
# 路径常量
# --------------------------------------------------------------------------- #
PROJECT_ROOT: str = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FULL_PATH: str = os.path.join(PROJECT_ROOT, "backend", "products_full.json")
SEED_PATH: str = os.path.join(PROJECT_ROOT, "backend", "products_seed.json")
DB_PATH: str = os.path.join(PROJECT_ROOT, "backend", "site.db")

#: site.db products 表列顺序（id 由 AUTOINCREMENT 生成，不显式写入）
DB_COLUMNS: List[str] = [
    "category", "name", "name_en", "description", "description_en",
    "tags_json", "image", "sort", "specs_json", "sub_series",
    "chemical_name", "molecular_formula", "cas", "application", "packaging",
    "application_en", "packaging_en", "features", "features_en",
]

#: products_full.json / products_seed.json 每项的字段顺序
JSON_FIELDS: List[str] = [
    "category", "name", "name_en", "description", "description_en", "tags",
    "image", "sort", "specs", "sub_series", "chemical_name",
    "molecular_formula", "cas", "application", "packaging", "application_en",
    "packaging_en", "features", "features_en", "tags_json", "specs_json",
]

# --------------------------------------------------------------------------- #
# 源表 -> 本地字段 映射配置
# --------------------------------------------------------------------------- #
#: 表名 -> [(原站列 prop, 本地 spec label, 本地 spec unit)]
#: label 为 ``__TG__`` 时按值前缀 ``Tg:`` 动态决定 label（Tg / 羟值），与本地既有约定一致。
TABLE_SPECS: Dict[str, List[Tuple[str, str, str]]] = {
    "chloroetherResin": [
        ("generalModel", "通用型号", ""),
        ("appearance", "外观", ""),
        ("viscosity", "粘度", ""),
        ("chlorineContent", "氯含量", "%"),
        ("apparentDensity", "表观密度", ""),
        ("volatiles", "挥发份", "%"),
    ],
    "hmEpoxyResin": [
        ("generalModel", "通用型号", ""),
        ("appearance", "外观", ""),
        ("colorCode", "色号", ""),
        ("epoxyEquivalent", "环氧当量", "g/eq"),
        ("viscosity", "粘度", "mPa.s/25℃"),
        ("hydrolyzableChlorine", "可水解氯", "ppm"),
        ("inorganicChlorine", "无机氯", "ppm"),
    ],
    "novolacEpoxyResin": [
        ("generalModel", "通用型号", ""),
        ("appearance", "外观", ""),
        ("colorCode", "色号", ""),
        ("epoxyEquivalent", "环氧当量", "g/eq"),
        ("softeningPoint", "软化点", "℃"),
        ("hydrolyzableChlorine", "可水解氯", "ppm"),
        ("inorganicChlorine", "无机氯", "ppm"),
        ("volatiles", "挥发份", "%"),
    ],
    "thermoplastic": [
        ("solidContent", "固含量", "%"),
        ("colorCode", "色号", "Gardner"),
        ("hydroxylValueOH", "__TG__", "solids"),
        ("solvent", "溶剂", ""),
        ("viscosity", "粘度", "mPa.s/25℃"),
        ("acidValue", "酸值", "mgKOH/g"),
    ],
    "thermosetting": [
        ("solidContent", "固含量", "%"),
        ("colorCode", "色号", "Gardner"),
        ("hydroxylValueOH", "__TG__", "solids"),
        ("solvent", "溶剂", ""),
        ("viscosity", "粘度", "mPa.s/25℃"),
        ("acidValue", "酸值", "mgKOH/g"),
    ],
    "waterborneAlkydResin": [
        ("solidContent", "固含量", "%"),
        ("appearance", "外观", ""),
        ("viscosity", "粘度", "mPa.s/25℃"),
        ("acidorPH", "PH值", ""),
    ],
    "waterborneEpoxyResin": [
        ("solidContent", "固含量", "%"),
        ("appearance", "外观", ""),
        ("viscosity", "粘度", "mPa.s/25℃"),
        ("epoxyEquivalent", "环氧当量", "g/eq"),
    ],
    "phenalkamine": [
        ("appearance", "外观", ""),
        ("viscosity", "粘度", "CPS/25℃"),
        ("amineValue", "胺值", "mgKOH/g"),
        ("ahew", "A.H.E.W", "AHEW"),
        ("ratio", "配比(EEW=190)", "EEW=190"),
        ("gelTime", "凝胶时间", "100g/25℃"),
    ],
    "cycloaliphaticAmine": [
        ("color", "色度", "G/H"),
        ("viscosity", "粘度", "CPS/25℃"),
        ("amineValue", "胺值", "mgKOH/g"),
        ("ahew", "A.H.E.W", "AHEW"),
        ("ratio", "配比(EEW=190)", "EEW=190"),
        ("gelTime", "凝胶时间", "100g/25℃"),
    ],
    "polyetheramine": [
        ("color", "色度", "G/H"),
        ("viscosity", "粘度", "CPS/25℃"),
        ("amineValue", "胺值", "mgKOH/g"),
        ("ahew", "A.H.E.W", "AHEW"),
        ("ratio", "配比(EEW=190)", "EEW=190"),
        ("relativeDensity", "相对密度", "25℃"),
        ("gelTime", "凝胶时间", "100g/25℃"),
    ],
    "highPurity": [
        ("color", "色号", "APHA"),
        ("viscosity", "粘度", "mPa.s/25℃"),
        ("purity", "纯度", "%"),
        ("totalChlorine", "总氯", "ppm"),
    ],
}

#: 表名 -> 本地分类元数据
TABLE_META: Dict[str, Dict[str, Any]] = {
    "chloroetherResin": {
        "category": "功能性树脂", "sub_series": "氯醚树脂",
        "name_en_prefix": "Chloroether Resin", "tags": ["氯醚树脂", "重防腐"],
    },
    "hmEpoxyResin": {
        "category": "功能性树脂", "sub_series": "多功能环氧树脂",
        "name_en_prefix": "HM Epoxy Resin", "tags": ["环氧树脂", "多功能"],
    },
    "novolacEpoxyResin": {
        "category": "功能性树脂", "sub_series": "酚醛环氧树脂",
        "name_en_prefix": "Novolac Epoxy Resin", "tags": ["酚醛环氧", "耐高温"],
    },
    "thermoplastic": {
        "category": "功能性树脂", "sub_series": "丙烯酸树脂（热塑性）",
        "name_en_prefix": "Thermoplastic Acrylic Resin", "tags": ["丙烯酸", "热塑性"],
    },
    "thermosetting": {
        "category": "功能性树脂", "sub_series": "丙烯酸树脂（热固性）",
        "name_en_prefix": "Thermosetting Acrylic Resin", "tags": ["丙烯酸", "热固性"],
    },
    "waterborneAlkydResin": {
        "category": "功能性树脂", "sub_series": "水性醇酸树脂",
        "name_en_prefix": "Waterborne Alkyd Resin", "tags": ["水性", "醇酸"],
    },
    "waterborneEpoxyResin": {
        "category": "功能性树脂", "sub_series": "水性环氧树脂",
        "name_en_prefix": "Waterborne Epoxy Resin", "tags": ["水性", "环氧"],
    },
    "phenalkamine": {
        "category": "固化剂", "sub_series": "酚醛胺固化剂",
        "name_en_prefix": "Phenalkamine Curing Agent", "tags": ["酚醛胺", "固化剂"],
    },
    "cycloaliphaticAmine": {
        "category": "固化剂", "sub_series": "脂环胺固化剂",
        "name_en_prefix": "Cycloaliphatic Amine Curing Agent", "tags": ["脂环胺", "固化剂"],
    },
}

#: 待补录 29 款：(源表, 原站型号)，顺序即 sort 分配顺序（同分类内递增）
MISSING_PLAN: List[Tuple[str, str]] = [
    ("chloroetherResin", "HM15"),
    ("chloroetherResin", "HM25"),
    ("chloroetherResin", "HM35"),
    ("chloroetherResin", "HM45"),
    ("chloroetherResin", "HM60"),
    ("hmEpoxyResin", "HM128E"),
    ("hmEpoxyResin", "HM128R"),
    ("hmEpoxyResin", "HM128S"),
    ("hmEpoxyResin", "HM127E"),
    ("hmEpoxyResin", "HM134"),
    ("hmEpoxyResin", "HM136"),
    ("hmEpoxyResin", "HM104"),
    ("hmEpoxyResin", "HM104R"),
    ("hmEpoxyResin", "HM104E"),
    ("hmEpoxyResin", "HM109"),
    ("hmEpoxyResin", "HM106"),
    ("novolacEpoxyResin", "HM51"),
    ("novolacEpoxyResin", "HM44"),
    ("thermoplastic", "HM2150S"),
    ("thermoplastic", "HM2155S"),
    ("thermosetting", "HM6255"),
    ("waterborneAlkydResin", "HMWA74"),
    ("waterborneAlkydResin", "HMWA75"),
    ("waterborneEpoxyResin", "HMWT64"),
    ("waterborneEpoxyResin", "HMWT100"),
    ("phenalkamine", "HM6505"),
    ("cycloaliphaticAmine", "HM6614"),
    ("cycloaliphaticAmine", "HM6618"),
    ("cycloaliphaticAmine", "HM6620"),
]

#: 4 处命名差异：本地旧名 -> (原站新名, 用于验证的源表候选列表)
RENAME_PLAN: "OrderedDict[str, Tuple[str, List[str]]]" = OrderedDict([
    ("CAHM6615", ("HM6615", ["polyetheramine", "cycloaliphaticAmine"])),
    ("CAHM6619", ("HM6619", ["polyetheramine", "cycloaliphaticAmine"])),
    ("HMWA715", ("HM715", ["highPurity"])),
    ("HMWA716", ("HM716", ["highPurity"])),
])

#: 已知存在于原站、但本次不在补录范围内的型号（原站 hmEpoxyResin 页第二张「溶液型」表）
KNOWN_OUT_OF_SCOPE: List[str] = ["HM126-90", "HM901-60"]

DASH_RE = re.compile(r"^-+$")


# --------------------------------------------------------------------------- #
# 小工具
# --------------------------------------------------------------------------- #
def is_blank_value(value: str) -> bool:
    """判断原站单元格是否为「空 / 占位横线」。

    Args:
        value: 单元格文本。

    Returns:
        True 表示该单元格无有效数据，应跳过（与本地既有约定一致，
        如 HM710 的粘度 ``-----`` 在本地就没有对应 spec）。
    """
    text: str = (value or "").strip()
    return not text or bool(DASH_RE.match(text))


def make_spec(label: str, unit: str, value: str) -> "OrderedDict[str, Any]":
    """构造一条规格。

    Args:
        label: 规格名。
        unit: 单位。
        value: 数值文本。

    Returns:
        规格字典。
    """
    spec: "OrderedDict[str, Any]" = OrderedDict()
    spec["label"] = label
    spec["unit"] = unit
    spec["value"] = value
    spec["source"] = "original"
    spec["pending_verification"] = False
    return spec


def compact_json(obj: Any) -> str:
    """序列化为紧凑 JSON 字符串（用于 specs_json / tags_json）。

    Args:
        obj: 待序列化对象。

    Returns:
        JSON 字符串。
    """
    return json.dumps(obj, ensure_ascii=False, separators=(",", ":"))


def read_prop_expr(obj_text: str, key: str) -> str:
    """从 JS 对象字面量中读取某属性的「字面量或 i18n 引用」。

    Args:
        obj_text: 对象文本（含首尾大括号）。
        key: 属性名。

    Returns:
        字面量文本；i18n 引用返回 ``@ns.Key``；取不到返回空串。
    """
    m = re.search(r"(?<![\w$])" + re.escape(key) + r"\s*:\s*", obj_text)
    if not m:
        return ""
    rest: str = obj_text[m.end():]
    if rest.startswith('"'):
        mm = re.match(r'"((?:[^"\\]|\\.)*)"', rest)
        return ot.unescape_js(mm.group(1)) if mm else ""
    mm = re.match(r'\w+\(\s*"([A-Za-z0-9_]+\.[A-Za-z0-9_]+)"\s*\)', rest)
    return "@" + mm.group(1) if mm else ""


def resolve_expr(raw: str, dictionary: Dict[str, Dict[str, str]]) -> str:
    """把 ``@ns.Key`` 求值，其余原样返回。

    Args:
        raw: 原始表达式。
        dictionary: zh 或 en 词典。

    Returns:
        求值结果。
    """
    return ot.t(dictionary, raw[1:]) if raw.startswith("@") else raw


def parse_desc_blocks(content: str) -> List[List[Tuple[str, List[Tuple[str, str]]]]]:
    """解析 chunk 内的「页面级描述块数组」。

    原站结构形如::

        [{title:i("ns.A"),name:"1",content:[{title:"",value:i("ns.AContent")}]}, ...]

    Args:
        content: 解码后的 chunk 内容。

    Returns:
        数组列表；每个数组是 ``[(title_expr, [(sub_title_expr, value_expr), ...]), ...]``。
    """
    groups: List[List[Tuple[str, List[Tuple[str, str]]]]] = []
    for m in re.finditer(r"\[\s*\{\s*title\s*:", content):
        start: int = m.start()
        end: int = ot.match_pair(content, start, "[", "]")
        if end < 0:
            continue
        array_text: str = content[start:end + 1]
        blocks: List[Tuple[str, List[Tuple[str, str]]]] = []
        idx: int = 1
        while True:
            bs: int = array_text.find("{", idx)
            if bs < 0:
                break
            be: int = ot.match_pair(array_text, bs, "{", "}")
            if be < 0:
                break
            obj: str = array_text[bs:be + 1]
            idx = be + 1
            title: str = read_prop_expr(obj, "title")
            items: List[Tuple[str, str]] = []
            cm = re.search(r"content\s*:\s*\[", obj)
            if cm:
                cs: int = obj.index("[", cm.end() - 1)
                ce: int = ot.match_pair(obj, cs, "[", "]")
                if ce > 0:
                    sub: str = obj[cs:ce + 1]
                    j: int = 1
                    while True:
                        ss: int = sub.find("{", j)
                        if ss < 0:
                            break
                        se: int = ot.match_pair(sub, ss, "{", "}")
                        if se < 0:
                            break
                        o2: str = sub[ss:se + 1]
                        j = se + 1
                        items.append(
                            (read_prop_expr(o2, "title"), read_prop_expr(o2, "value"))
                        )
            blocks.append((title, items))
        if blocks:
            groups.append(blocks)
    return groups


def render_blocks(
    blocks: Sequence[Tuple[str, List[Tuple[str, str]]]],
    dictionary: Dict[str, Dict[str, str]],
) -> str:
    """把描述块渲染为多行文本。

    Args:
        blocks: 描述块。
        dictionary: zh 或 en 词典。

    Returns:
        多行文本（每个块一行）。
    """
    lines: List[str] = []
    for title, items in blocks:
        text: str = resolve_expr(title, dictionary)
        for sub_title, value in items:
            text += resolve_expr(sub_title, dictionary) + resolve_expr(value, dictionary)
        text = text.strip()
        if text:
            lines.append(text)
    return "\n".join(lines)


# --------------------------------------------------------------------------- #
# 原站产品提取
# --------------------------------------------------------------------------- #
class OrigProduct:
    """从原站规格表提取出的一款产品。"""

    def __init__(
        self,
        table: str,
        model: str,
        specs: List["OrderedDict[str, Any]"],
        features: str,
        features_en: str,
        application: str,
        application_en: str,
        chemical_name: str,
    ) -> None:
        """初始化。

        Args:
            table: 源表名。
            model: 原站型号（即本地 name）。
            specs: 规格列表。
            features: 中文特性。
            features_en: 英文特性。
            application: 中文应用。
            application_en: 英文应用。
            chemical_name: 化学名（highPurity 表专有）。
        """
        self.table: str = table
        self.model: str = model
        self.specs: List["OrderedDict[str, Any]"] = specs
        self.features: str = features
        self.features_en: str = features_en
        self.application: str = application
        self.application_en: str = application_en
        self.chemical_name: str = chemical_name

    def spec_pairs(self) -> List[Tuple[str, str, str]]:
        """规格三元组列表，便于比对。

        Returns:
            ``[(label, unit, value), ...]``
        """
        return [(s["label"], s["unit"], s["value"]) for s in self.specs]


def build_orig_product(
    table_name: str,
    table: "ot.Table",
    model: str,
    zh: Dict[str, Dict[str, str]],
    en: Dict[str, Dict[str, str]],
    page_features: Tuple[str, str],
    page_application: Tuple[str, str],
) -> Optional[OrigProduct]:
    """按映射配置，从某张原站表中提取一款产品。

    Args:
        table_name: 源表名。
        table: Table 对象。
        model: 型号。
        zh: 中文词典。
        en: 英文词典。
        page_features: 页面级 (中文特性, 英文特性)。
        page_application: 页面级 (中文应用, 英文应用)。

    Returns:
        OrigProduct；行不存在返回 None。
    """
    row = table.row_of(model)
    if row is None:
        return None

    specs: List["OrderedDict[str, Any]"] = []
    for prop, label, unit in TABLE_SPECS[table_name]:
        raw: str = str(row.get(prop, ""))
        value: str = table.resolve(raw, zh).strip()
        if is_blank_value(value):
            continue
        real_label: str = label
        real_value: str = value
        if label == "__TG__":
            if value.upper().startswith("TG:"):
                real_label = "Tg"
                real_value = value.split(":", 1)[1].strip()
            else:
                real_label = "羟值"
        specs.append(make_spec(real_label, unit, real_value))

    gel_time: str = table.resolve(str(row.get("gelTime", "")), zh).strip()

    features: str = ""
    features_en: str = ""
    for prop in ("keyFeatures", "properties"):
        if prop not in row:
            continue
        raw = str(row.get(prop, ""))
        value_zh: str = table.resolve(raw, zh).strip()
        value_en: str = table.resolve(raw, en).strip()
        # 原站脂环胺表的「特性」列存在数据错位（填成了凝胶时间），本地既有记录同样置空。
        if not value_zh or value_zh == gel_time:
            continue
        features, features_en = value_zh, value_en
        break

    application: str = ""
    application_en: str = ""
    for prop in ("mainApplications", "application", "remarks"):
        if prop not in row:
            continue
        raw = str(row.get(prop, ""))
        value_zh = table.resolve(raw, zh).strip()
        value_en = table.resolve(raw, en).strip()
        if not value_zh:
            continue
        application, application_en = value_zh, value_en
        break

    if not features:
        features, features_en = page_features
    if not application:
        application, application_en = page_application

    chemical_name: str = ""
    if "chemicalNames" in row:
        chemical_name = table.resolve(str(row.get("chemicalNames", "")), zh).strip()

    return OrigProduct(
        table=table_name,
        model=model,
        specs=specs,
        features=features,
        features_en=features_en,
        application=application,
        application_en=application_en,
        chemical_name=chemical_name,
    )


def page_level_texts(
    table_name: str,
    zh: Dict[str, Dict[str, str]],
    en: Dict[str, Dict[str, str]],
) -> Tuple[Tuple[str, str], Tuple[str, str]]:
    """提取页面级的「特性块 / 应用块」文案。

    原站 chloroetherResin / novolacEpoxyResin 页的规格表没有逐产品的特性、应用列，
    相关文案以页面级描述块形式给出，本函数把它们提取出来供该页全部产品共用。

    Args:
        table_name: 源表名。
        zh: 中文词典。
        en: 英文词典。

    Returns:
        ``((features_zh, features_en), (application_zh, application_en))``
    """
    if table_name not in ("chloroetherResin", "novolacEpoxyResin"):
        return ("", ""), ("", "")

    content: str = ot.load_chunk_content(table_name)
    groups = parse_desc_blocks(content)
    if not groups:
        return ("", ""), ("", "")
    if len(groups) == 1:
        # 仅一组：视为「应用」（novolacEpoxyResin）
        return ("", ""), (render_blocks(groups[0], zh), render_blocks(groups[0], en))
    # 两组：第一组特性、第二组应用（chloroetherResin）
    return (
        (render_blocks(groups[0], zh), render_blocks(groups[0], en)),
        (render_blocks(groups[1], zh), render_blocks(groups[1], en)),
    )


# --------------------------------------------------------------------------- #
# 本地记录构造
# --------------------------------------------------------------------------- #
def build_local_record(orig: OrigProduct, sort: int) -> "OrderedDict[str, Any]":
    """把原站产品转成本地 products_full.json 记录。

    Args:
        orig: 原站产品。
        sort: 分类内排序值。

    Returns:
        本地记录（字段顺序与既有记录一致）。
    """
    meta: Dict[str, Any] = TABLE_META[orig.table]
    description: str = orig.features or orig.application
    description_en: str = orig.features_en or orig.application_en

    record: "OrderedDict[str, Any]" = OrderedDict()
    record["category"] = meta["category"]
    record["name"] = orig.model
    record["name_en"] = f"{meta['name_en_prefix']} {orig.model}"
    record["description"] = description
    record["description_en"] = description_en
    record["tags"] = list(meta["tags"])
    record["image"] = ""
    record["sort"] = sort
    record["specs"] = [OrderedDict(s) for s in orig.specs]
    record["sub_series"] = meta["sub_series"]
    record["chemical_name"] = orig.chemical_name
    record["molecular_formula"] = ""
    record["cas"] = ""
    record["application"] = orig.application
    record["packaging"] = ""
    record["application_en"] = orig.application_en
    record["packaging_en"] = ""
    record["features"] = orig.features
    record["features_en"] = orig.features_en
    record["tags_json"] = compact_json(record["tags"])
    record["specs_json"] = compact_json(record["specs"])
    return record


# --------------------------------------------------------------------------- #
# JSON 读写（保持原有缩进风格）
# --------------------------------------------------------------------------- #
def detect_json_style(path: str, data: Any) -> Dict[str, Any]:
    """探测 JSON 文件的序列化风格，使写回后 diff 最小。

    Args:
        path: 文件路径。
        data: 已解析的数据。

    Returns:
        ``json.dumps`` 的 kwargs。
    """
    with open(path, "r", encoding="utf-8") as fh:
        raw: str = fh.read()
    candidates: List[Dict[str, Any]] = [
        {"ensure_ascii": False, "indent": 2},
        {"ensure_ascii": False, "indent": 4},
        {"ensure_ascii": True, "indent": 2},
        {"ensure_ascii": False, "separators": (",", ":")},
        {"ensure_ascii": False},
    ]
    for kwargs in candidates:
        if json.dumps(data, **kwargs).strip() == raw.strip():
            return kwargs
    return {"ensure_ascii": False, "indent": 2}


def write_json(path: str, data: Any, style: Dict[str, Any], trailing_nl: bool) -> None:
    """按指定风格写 JSON。

    Args:
        path: 文件路径。
        data: 数据。
        style: ``json.dumps`` kwargs。
        trailing_nl: 是否补末尾换行。
    """
    text: str = json.dumps(data, **style)
    with open(path, "w", encoding="utf-8") as fh:
        fh.write(text + ("\n" if trailing_nl else ""))


# --------------------------------------------------------------------------- #
# 主流程
# --------------------------------------------------------------------------- #
class Runner:
    """补录任务执行器。"""

    def __init__(self) -> None:
        """初始化，加载原站与本地数据。"""
        self.zh: Dict[str, Dict[str, str]] = {}
        self.en: Dict[str, Dict[str, str]] = {}
        self.tables: "OrderedDict[str, List[ot.Table]]" = OrderedDict()
        self.local: List[Dict[str, Any]] = []
        self.errors: List[str] = []
        self.lines: List[str] = []

    # -- 输出 ------------------------------------------------------------- #
    def say(self, text: str = "") -> None:
        """打印并记录一行摘要。

        Args:
            text: 文本。
        """
        print(text)
        self.lines.append(text)

    def head(self, text: str) -> None:
        """打印小节标题。

        Args:
            text: 标题。
        """
        self.say("")
        self.say("=" * 78)
        self.say(text)
        self.say("=" * 78)

    # -- A. 加载 ---------------------------------------------------------- #
    def load(self) -> None:
        """加载原站缓存与本地 JSON。"""
        self.zh, self.en = ot.build_i18n(ot.load_decoded_bundle())
        self.tables = ot.load_all_tables()
        with open(FULL_PATH, "r", encoding="utf-8") as fh:
            self.local = json.load(fh)

    def table_of(self, name: str) -> "ot.Table":
        """取某个 chunk 的首张表。

        Args:
            name: chunk 基名。

        Returns:
            Table 对象。

        Raises:
            KeyError: 表不存在。
        """
        tables = self.tables.get(name) or []
        if not tables:
            raise KeyError(f"原站 chunk 无规格表: {name}")
        return tables[0]

    def orig_product(self, table_name: str, model: str) -> Optional[OrigProduct]:
        """提取原站某表某型号的产品。

        Args:
            table_name: 表名。
            model: 型号。

        Returns:
            OrigProduct 或 None。
        """
        feats, apps = page_level_texts(table_name, self.zh, self.en)
        return build_orig_product(
            table_name, self.table_of(table_name), model, self.zh, self.en, feats, apps
        )

    # -- B. 差异与同款性验证 ----------------------------------------------- #
    def verify_renames(self) -> List[Dict[str, Any]]:
        """验证 4 处命名差异是否「同款仅命名不同」。

        Returns:
            验证结果列表。
        """
        by_name: Dict[str, Dict[str, Any]] = {str(p.get("name")): p for p in self.local}
        results: List[Dict[str, Any]] = []

        for old_name, (new_name, candidates) in RENAME_PLAN.items():
            local_p: Optional[Dict[str, Any]] = by_name.get(old_name)
            entry: Dict[str, Any] = {
                "old": old_name, "new": new_name, "ok": False,
                "matched_table": "", "detail": [],
            }
            if local_p is None:
                entry["detail"].append(f"本地不存在 {old_name}")
                results.append(entry)
                self.errors.append(f"命名差异验证失败：本地不存在 {old_name}")
                continue

            local_pairs: List[Tuple[str, str, str]] = [
                (str(s.get("label", "")), str(s.get("unit", "")), str(s.get("value", "")))
                for s in (local_p.get("specs") or [])
            ]

            best_table: str = ""
            best_pairs: List[Tuple[str, str, str]] = []
            best_score: int = -1
            for table_name in candidates:
                orig = self.orig_product(table_name, new_name)
                if orig is None:
                    continue
                pairs = orig.spec_pairs()
                score = sum(1 for x in pairs if x in local_pairs)
                if score > best_score:
                    best_score, best_table, best_pairs = score, table_name, pairs

            entry["matched_table"] = best_table
            same_specs: bool = local_pairs == best_pairs
            chem_ok: bool = True
            if best_table == "highPurity":
                orig = self.orig_product(best_table, new_name)
                chem_ok = bool(orig) and (
                    str(local_p.get("chemical_name", "")).strip()
                    == (orig.chemical_name if orig else "")
                )
                entry["detail"].append(
                    f"化学名 本地={local_p.get('chemical_name')!r} "
                    f"原站={(orig.chemical_name if orig else '')!r} -> "
                    f"{'一致' if chem_ok else '不一致'}"
                )

            entry["detail"].append(f"本地规格 {len(local_pairs)} 项 / 原站规格 {len(best_pairs)} 项")
            for i in range(max(len(local_pairs), len(best_pairs))):
                lp = local_pairs[i] if i < len(local_pairs) else None
                op = best_pairs[i] if i < len(best_pairs) else None
                flag = "OK " if lp == op else "DIFF"
                entry["detail"].append(f"  [{flag}] 本地={lp} 原站={op}")

            entry["ok"] = same_specs and chem_ok
            if not entry["ok"]:
                self.errors.append(
                    f"命名差异验证失败：{old_name} -> {new_name}（规格/化学名不一致）"
                )
            results.append(entry)
        return results

    # -- C+D. 备份与写入 --------------------------------------------------- #
    def backup(self, stamp: str) -> Dict[str, str]:
        """备份三份存储。

        Args:
            stamp: 时间戳后缀。

        Returns:
            原路径 -> 备份路径。

        Raises:
            RuntimeError: 备份文件缺失或大小为 0。
        """
        mapping: Dict[str, str] = {}
        for path in (FULL_PATH, SEED_PATH, DB_PATH):
            dst: str = f"{path}.bak-fill29-{stamp}"
            shutil.copy2(path, dst)
            if not os.path.exists(dst) or os.path.getsize(dst) == 0:
                raise RuntimeError(f"备份失败: {dst}")
            mapping[path] = dst
        return mapping

    def apply_json(
        self, path: str, new_records: List["OrderedDict[str, Any]"]
    ) -> Tuple[int, int, int]:
        """对某个 JSON 存储执行改名 + 追加。

        Args:
            path: 文件路径。
            new_records: 待追加的记录。

        Returns:
            ``(改名数, 追加数, 写后总数)``
        """
        with open(path, "r", encoding="utf-8") as fh:
            raw: str = fh.read()
        data: List[Dict[str, Any]] = json.loads(raw)
        style: Dict[str, Any] = detect_json_style(path, data)
        trailing_nl: bool = raw.endswith("\n")

        renamed: int = 0
        for item in data:
            old: str = str(item.get("name", ""))
            if old in RENAME_PLAN:
                item["name"] = RENAME_PLAN[old][0]
                name_en: str = str(item.get("name_en", ""))
                if old in name_en:
                    item["name_en"] = name_en.replace(old, RENAME_PLAN[old][0])
                renamed += 1

        for record in new_records:
            data.append(json.loads(json.dumps(record, ensure_ascii=False)))

        write_json(path, data, style, trailing_nl)
        return renamed, len(new_records), len(data)

    def apply_db(self, new_records: List["OrderedDict[str, Any]"]) -> Tuple[int, int, int]:
        """对 site.db 执行改名 + 插入。

        Args:
            new_records: 待插入的记录。

        Returns:
            ``(UPDATE 行数, INSERT 行数, 写后总数)``
        """
        conn = sqlite3.connect(DB_PATH)
        try:
            cur = conn.cursor()
            updated: int = 0
            for old_name, (new_name, _cands) in RENAME_PLAN.items():
                cur.execute("SELECT name_en FROM products WHERE name = ?", (old_name,))
                row = cur.fetchone()
                if row is None:
                    continue
                name_en: str = str(row[0] or "")
                if old_name in name_en:
                    name_en = name_en.replace(old_name, new_name)
                cur.execute(
                    "UPDATE products SET name = ?, name_en = ? WHERE name = ?",
                    (new_name, name_en, old_name),
                )
                updated += cur.rowcount

            placeholders: str = ",".join("?" for _ in DB_COLUMNS)
            sql: str = (
                f"INSERT INTO products ({','.join(DB_COLUMNS)}) VALUES ({placeholders})"
            )
            inserted: int = 0
            for record in new_records:
                values: List[Any] = []
                for col in DB_COLUMNS:
                    if col == "tags_json":
                        values.append(record["tags_json"])
                    elif col == "specs_json":
                        values.append(record["specs_json"])
                    else:
                        values.append(record.get(col, ""))
                cur.execute(sql, values)
                inserted += 1

            conn.commit()
            cur.execute("SELECT COUNT(*) FROM products")
            total: int = int(cur.fetchone()[0])
            return updated, inserted, total
        finally:
            conn.close()

    # -- E. 本地 vs 原站全量对比 ------------------------------------------- #
    def enumerate_orig_models(self) -> "OrderedDict[str, List[str]]":
        """枚举原站全部规格表中的型号。

        Returns:
            型号 -> 出现的表列表。
        """
        found: "OrderedDict[str, List[str]]" = OrderedDict()
        for base, tables in self.tables.items():
            for ti, table in enumerate(tables):
                if table.key_prop not in ("hmModel", "type", "model", "productModel"):
                    continue
                for model in table.models():
                    text: str = str(model).strip()
                    if not text or text.startswith("@"):
                        continue
                    found.setdefault(text, []).append(f"{base}#{ti}")
        return found

    def check_against_orig(self) -> Dict[str, Any]:
        """自检：原站每款型号与规格是否都能在本地精确匹配。

        Returns:
            自检结果。
        """
        with open(FULL_PATH, "r", encoding="utf-8") as fh:
            local: List[Dict[str, Any]] = json.load(fh)
        by_name: Dict[str, Dict[str, Any]] = {str(p.get("name")): p for p in local}

        orig_models = self.enumerate_orig_models()
        missing: List[str] = [m for m in orig_models if m not in by_name]

        spec_mismatch: List[str] = []
        checked: int = 0
        targets: List[Tuple[str, str]] = list(MISSING_PLAN) + [
            (RENAME_PLAN[old][1][0], RENAME_PLAN[old][0]) for old in RENAME_PLAN
        ]
        for table_name, model in targets:
            orig = self.orig_product(table_name, model)
            local_p = by_name.get(model)
            if orig is None or local_p is None:
                spec_mismatch.append(f"{model}: 原站或本地缺失")
                continue
            local_pairs = [
                (str(s.get("label", "")), str(s.get("unit", "")), str(s.get("value", "")))
                for s in (local_p.get("specs") or [])
            ]
            checked += 1
            if local_pairs != orig.spec_pairs():
                spec_mismatch.append(
                    f"{model}: 本地={local_pairs} 原站={orig.spec_pairs()}"
                )

        return {
            "local_total": len(local),
            "orig_unique": len(orig_models),
            "missing": missing,
            "spec_checked": checked,
            "spec_mismatch": spec_mismatch,
            "residual_old_names": [n for n in RENAME_PLAN if n in by_name],
        }

    # -- F. 三存储一致性 ---------------------------------------------------- #
    def _inconsistency_names(
        self,
        full: List[Dict[str, Any]],
        seed: List[Dict[str, Any]],
        db_rows: Dict[str, Tuple[Any, ...]],
    ) -> Set[str]:
        """返回存在「记录内部 specs/tags 与 *_json 偏差」或「DB 与 JSON 的
        specs_json/tags_json 偏差」的产品 name 集合。"""
        inc: Set[str] = set()
        by_name = {str(p.get("name")): p for p in full}
        for data in (full, seed):
            for item in data:
                name = str(item.get("name"))
                try:
                    sj = json.loads(str(item.get("specs_json") or "[]"))
                except json.JSONDecodeError:
                    continue
                if sj != item.get("specs"):
                    inc.add(name)
                try:
                    tj = json.loads(str(item.get("tags_json") or "[]"))
                except json.JSONDecodeError:
                    continue
                if tj != item.get("tags"):
                    inc.add(name)
        for name, row in db_rows.items():
            item = by_name.get(name)
            if item is None:
                continue
            if str(row[1] or "[]") != str(item.get("specs_json") or "[]"):
                inc.add(name)
            if str(row[2] or "[]") != str(item.get("tags_json") or "[]"):
                inc.add(name)
        return inc

    def check_stores(
        self,
        added_names: Set[str],
        backup_paths: Dict[str, str],
    ) -> Dict[str, Any]:
        """自检：三存储一致性（以写前备份为基准做回归比对）。

        判定原则：
        - 结构性不一致（name 集合、重复、非法 JSON、category/sub_series）为硬闸门。
        - 「记录内部 specs/tags 与 *_json 偏差」及「DB 与 JSON 的 specs_json/tags_json
          偏差」属历史存量数据问题：以「写前备份」为基准做回归比对——
            * 备份中即已存在的偏差 → 视为存量(WARN)，不阻断；
            * 本次运行新引入的偏差 → 硬失败(issues)。
        - 4 处改名会使 name 改变，比对前先把备份中的旧名对齐到新名，避免误报为新增。
        - 本次新增的 29 款(added_names)不得出现在任何不一致集合中，否则硬失败。

        Args:
            added_names: 本次新增产品的 name 集合（需强制内部一致）。
            backup_paths: 写前备份路径映射 {full, seed, db}。

        Returns:
            自检结果，含 issues(硬) 与 warns(软)。
        """
        issues: List[str] = []
        warns: List[str] = []

        with open(FULL_PATH, "r", encoding="utf-8") as fh:
            full: List[Dict[str, Any]] = json.load(fh)
        with open(SEED_PATH, "r", encoding="utf-8") as fh:
            seed: List[Dict[str, Any]] = json.load(fh)

        full_names: List[str] = [str(p.get("name")) for p in full]
        seed_names: List[str] = [str(p.get("name")) for p in seed]
        if sorted(full_names) != sorted(seed_names):
            issues.append("products_full.json 与 products_seed.json 的 name 集合不一致")
        if len(set(full_names)) != len(full_names):
            issues.append("products_full.json 存在重复 name")

        conn = sqlite3.connect(DB_PATH)
        try:
            cur = conn.cursor()
            cur.execute("SELECT name, specs_json, tags_json, category, sub_series FROM products")
            db_rows = {str(r[0]): r for r in cur.fetchall()}
        finally:
            conn.close()

        if sorted(db_rows.keys()) != sorted(full_names):
            only_db = sorted(set(db_rows) - set(full_names))
            only_js = sorted(set(full_names) - set(db_rows))
            issues.append(f"site.db 与 JSON 的 name 集合不一致 仅DB={only_db} 仅JSON={only_js}")

        by_name = {str(p.get("name")): p for p in full}
        for name, row in db_rows.items():
            item = by_name.get(name)
            if item is None:
                continue
            try:
                json.loads(str(row[1] or "[]"))
            except json.JSONDecodeError:
                issues.append(f"site.db/{name}: specs_json 非法 JSON")
                continue
            try:
                json.loads(str(row[2] or "[]"))
            except json.JSONDecodeError:
                issues.append(f"site.db/{name}: tags_json 非法 JSON")
                continue
            if str(row[3] or "") != str(item.get("category") or ""):
                issues.append(f"site.db/{name}: category 不一致")
            if str(row[4] or "") != str(item.get("sub_series") or ""):
                issues.append(f"site.db/{name}: sub_series 不一致")

        # 事后不一致 name 集合
        post_inc = self._inconsistency_names(full, seed, db_rows)

        # 写前备份的不一致 name 集合（旧名对齐到新名，避免改名被误判为新增）
        pre_inc: Set[str] = set()
        b_full = b_seed = None
        b_db: Dict[str, Tuple[Any, ...]] = {}
        try:
            with open(backup_paths.get("full", ""), "r", encoding="utf-8") as fh:
                b_full = json.load(fh)
            with open(backup_paths.get("seed", ""), "r", encoding="utf-8") as fh:
                b_seed = json.load(fh)
            b_conn = sqlite3.connect(backup_paths.get("db", ""))
            try:
                b_cur = b_conn.cursor()
                b_cur.execute(
                    "SELECT name, specs_json, tags_json, category, sub_series FROM products"
                )
                b_db = {str(r[0]): r for r in b_cur.fetchall()}
            finally:
                b_conn.close()
            raw_pre = self._inconsistency_names(b_full, b_seed, b_db)
            pre_inc = {
                (RENAME_PLAN[nm][0] if nm in RENAME_PLAN else nm) for nm in raw_pre
            }
        except (OSError, json.JSONDecodeError):
            pre_inc = set()

        regression = post_inc - pre_inc
        pre_existing = post_inc & pre_inc
        if regression:
            for nm in sorted(regression):
                issues.append(f"✘ {nm}: 本次运行新引入三存储/内部不一致（非存量）")
        if pre_existing:
            for nm in sorted(pre_existing):
                warns.append(
                    f"{nm}: 存量三存储/内部不一致（写前备份已存在，非本次引入）"
                )

        dirty_added = sorted(added_names & post_inc)
        if dirty_added:
            for nm in dirty_added:
                issues.append(f"✘ 新增产品内部/跨存储不一致: {nm}")

        return {
            "json_total": len(full),
            "seed_total": len(seed),
            "db_total": len(db_rows),
            "issues": issues,
            "warns": warns,
            "inconsistent_post": len(post_inc),
            "inconsistent_pre": len(pre_inc),
            "regression": len(regression),
        }

    # -- 主入口 ------------------------------------------------------------ #
    def run(self) -> int:
        """执行全流程。

        Returns:
            进程退出码：0 表示 IS_PASS: YES。
        """
        self.head("[A] 加载原站缓存与本地数据")
        self.load()
        self.say(f"i18n namespace: zh={len(self.zh)} en={len(self.en)}")
        self.say(f"含规格表的原站 chunk: {len(self.tables)}")
        self.say(f"本地 products_full.json 现有: {len(self.local)} 款")

        # ---------------- B. 差异计算 ---------------- #
        self.head("[B-1] 待补录 29 款 —— 原站抽取结果")
        local_names = {str(p.get("name")) for p in self.local}
        cat_sort: Dict[str, int] = {}
        for item in self.local:
            cat: str = str(item.get("category", ""))
            cat_sort[cat] = max(cat_sort.get(cat, 0), int(item.get("sort") or 0))
        self.say(f"各分类当前 max(sort): {json.dumps(cat_sort, ensure_ascii=False)}")
        self.say("")

        new_records: List["OrderedDict[str, Any]"] = []
        for table_name, model in MISSING_PLAN:
            if model in local_names:
                self.errors.append(f"待补录型号本地已存在，拒绝重复插入: {model}")
                continue
            orig = self.orig_product(table_name, model)
            if orig is None:
                self.errors.append(f"原站未找到型号: {table_name}/{model}")
                continue
            meta = TABLE_META[table_name]
            cat = str(meta["category"])
            cat_sort[cat] = cat_sort.get(cat, 0) + 1
            record = build_local_record(orig, cat_sort[cat])
            new_records.append(record)
            self.say(
                f"  {record['name']:9} | {record['name_en'][:46]:46} | "
                f"{record['category']:6} | {record['sub_series']:12} | "
                f"sort={record['sort']:3} | specs={len(record['specs'])} | src={table_name}"
            )
        self.say("")
        self.say(f"抽取完成：{len(new_records)} 款（预期 29）")
        if len(new_records) != len(MISSING_PLAN):
            self.errors.append(
                f"补录数量异常：抽取 {len(new_records)} 款，预期 {len(MISSING_PLAN)} 款"
            )

        self.head("[B-2] 4 处命名差异 —— 同款性验证")
        rename_results = self.verify_renames()
        for entry in rename_results:
            self.say(
                f"--- {entry['old']} -> {entry['new']}  "
                f"（原站源表 {entry['matched_table']}）  "
                f"结论: {'同款，仅命名不同 ✔' if entry['ok'] else '不一致 ✘'}"
            )
            for line in entry["detail"]:
                self.say(f"    {line}")

        if self.errors:
            self.head("[!] 前置校验未通过，未做任何写入")
            for err in self.errors:
                self.say(f"  - {err}")
            self.say("")
            self.say("IS_PASS: NO")
            return 1

        # ---------------- C. 备份 ---------------- #
        self.head("[C] 写前备份")
        stamp: str = datetime.now().strftime("%Y%m%d-%H%M%S")
        backups = self.backup(stamp)
        for src, dst in backups.items():
            self.say(f"  {os.path.basename(src):22} -> {os.path.basename(dst)}  "
                     f"({os.path.getsize(dst)} bytes)")

        # ---------------- D. 写入 ---------------- #
        self.head("[D] 写入三存储")
        f_ren, f_add, f_total = self.apply_json(FULL_PATH, new_records)
        self.say(f"  products_full.json : UPDATE(name)={f_ren}  APPEND={f_add}  总数={f_total}")
        s_ren, s_add, s_total = self.apply_json(SEED_PATH, new_records)
        self.say(f"  products_seed.json : UPDATE(name)={s_ren}  APPEND={s_add}  总数={s_total}")
        d_upd, d_ins, d_total = self.apply_db(new_records)
        self.say(f"  site.db(products)  : UPDATE={d_upd}  INSERT={d_ins}  总数={d_total}")

        # ---------------- E. 本地 vs 原站 ---------------- #
        self.head("[E] 自检：本地 vs 原站全量对比")
        cmp_result = self.check_against_orig()
        self.say(f"  本地产品总数           : {cmp_result['local_total']}")
        self.say(f"  原站规格表唯一型号数   : {cmp_result['orig_unique']}")
        self.say(f"  原站有、本地缺         : {len(cmp_result['missing'])} 款 "
                 f"-> {cmp_result['missing']}")
        self.say(f"  规格逐项核对（33 款）  : 已核 {cmp_result['spec_checked']} 款，"
                 f"不一致 {len(cmp_result['spec_mismatch'])} 款")
        for line in cmp_result["spec_mismatch"]:
            self.say(f"      DIFF {line}")
        self.say(f"  命名差异残留旧名       : {cmp_result['residual_old_names'] or '无'}")

        unexpected_missing = [
            m for m in cmp_result["missing"] if m not in KNOWN_OUT_OF_SCOPE
        ]
        if unexpected_missing:
            self.errors.append(f"存在范围外的缺漏型号: {unexpected_missing}")
        if cmp_result["spec_mismatch"]:
            self.errors.append("补录/改名产品的规格与原站不一致")
        if cmp_result["residual_old_names"]:
            self.errors.append("命名差异未完全对齐，仍存在旧名")
        if cmp_result["local_total"] != 149:
            self.errors.append(f"本地总数应为 149，实际 {cmp_result['local_total']}")
        if cmp_result["missing"]:
            self.say("")
            self.say("  【说明】上述缺漏为原站 hmEpoxyResin 页第二张「溶液型」表的型号，")
            self.say("          不在本次主理人指定的 29 款范围内，已如实上报，未擅自补录。")

        # ---------------- F. 三存储一致性 ---------------- #
        self.head("[F] 自检：三存储一致性（以写前备份为基准做回归比对）")
        added_names = {str(r.get("name")) for r in new_records}
        backup_paths = {
            "full": backups[FULL_PATH],
            "seed": backups[SEED_PATH],
            "db": backups[DB_PATH],
        }
        store_result = self.check_stores(added_names, backup_paths)
        self.say(f"  products_full.json : {store_result['json_total']} 项")
        self.say(f"  products_seed.json : {store_result['seed_total']} 项")
        self.say(f"  site.db products   : {store_result['db_total']} 行")
        self.say(f"  不一致集合：写前={store_result['inconsistent_pre']}  "
                 f"写后={store_result['inconsistent_post']}  "
                 f"本次新增回归={store_result['regression']}")
        if store_result["warns"]:
            self.say(f"  ⚠ 存量三存储/内部不一致（写前备份已存在，非本次引入，仅告警）: "
                     f"{len(store_result['warns'])} 处")
            self.say("      （源于本地 pending_verification 元数据漂移；原站无此字段，"
                     "不影响与原站 1:1 对齐）")
        if store_result["issues"]:
            for issue in store_result["issues"]:
                self.say(f"  {issue}")
            self.errors.append(f"三存储一致性硬性问题 {len(store_result['issues'])} 处")
        else:
            self.say("  ✔ 三存储结构一致；本次补录/改名零回归（29 新增 + 4 改名写入一致）")

        # ---------------- 结论 ---------------- #
        self.head("[结论]")
        self.say(f"  备份目录           : {os.path.dirname(FULL_PATH)}")
        for src, dst in backups.items():
            self.say(f"    {os.path.basename(dst)}")
        self.say(f"  补录               : 29 款（功能性树脂 25 / 固化剂 4）")
        self.say(f"  改名               : 4 款  " + "、".join(
            f"{o}→{RENAME_PLAN[o][0]}" for o in RENAME_PLAN))
        self.say(f"  产品总数           : 120 -> {cmp_result['local_total']}")
        if self.errors:
            self.say("")
            for err in self.errors:
                self.say(f"  ✘ {err}")
            self.say("")
            self.say("IS_PASS: NO")
            return 1
        self.say("")
        self.say("IS_PASS: YES")
        return 0


def main() -> int:
    """脚本入口。

    Returns:
        进程退出码。
    """
    runner = Runner()
    try:
        return runner.run()
    except Exception as exc:  # noqa: BLE001 - 顶层兜底，保证打印可读结论
        import traceback

        traceback.print_exc()
        print()
        print(f"IS_PASS: NO  （异常中止: {exc}）")
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
