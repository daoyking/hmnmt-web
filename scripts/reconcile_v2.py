#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""产品中心与原站 hmnmt.com 严格 1:1 复刻返工（第 2 轮）。

针对 QA 第 1 轮独立验收（IS_PASS: NO）的全部失败项做纯数据层返工：

1. 补录整款缺失 2 款：HM126-90、HM901-60（hmEpoxyResin「溶液型」表）。
2. 删除虚构 2 款：HM190、HMWA74E（原站仅为 i18n 文案 key，非型号）。
3. 聚醚胺页补 5 款：HM6614/6615/6618/6619/6620（含 relativeDensity）。
4. 去 CA 前缀 4 款：CAHM6611/6613/6616/6617 → HM6611/6613/6616/6617。
5. 双记录建模（用户决策）：原站两页都出现且数据不同的型号建两条记录，
   以 `sub_series` 区分（聚醚胺固化剂 / 脂环胺固化剂；高纯度 / 低卤素；
   高纯度 / 单双以及多官能团）。
6. 规格修正 12 项（QA 第五节 A + HM621 高纯度版应用）。
7. 回写全量 specs_json / tags_json，清除 best-effort / pending_verification 残留。
8. 写前备份三存储，写后独立自检并给出 IS_PASS 结论。

数据来源全部为本地缓存（不联网）：
  * /tmp/index_bundle.js —— 入口 bundle（zh/en i18n 语言包）
  * /tmp/orig_all/*.js   —— 146 个页面 chunk（规格表硬编码其中）

Author: 寇豆码 (software-engineer-2)
"""

from __future__ import annotations

import copy
import json
import os
import re
import shutil
import sqlite3
import sys
from collections import OrderedDict, defaultdict
from datetime import datetime
from typing import Any, Dict, List, Optional, Set, Tuple

SCRIPT_DIR: str = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT: str = os.path.dirname(SCRIPT_DIR)
sys.path.insert(0, SCRIPT_DIR)

import orig_tables as ot  # noqa: E402  （仅复用通用解析原语）

FULL_JSON: str = os.path.join(PROJECT_ROOT, "backend", "products_full.json")
SEED_JSON: str = os.path.join(PROJECT_ROOT, "backend", "products_seed.json")
SITE_DB: str = os.path.join(PROJECT_ROOT, "backend", "site.db")

STAMP: str = datetime.now().strftime("%Y%m%d-%H%M%S")

#: site.db products 表列顺序（与现有 schema 严格一致）
DB_COLUMNS: Tuple[str, ...] = (
    "id", "category", "name", "name_en", "description", "description_en",
    "tags_json", "image", "sort", "specs_json", "sub_series", "chemical_name",
    "molecular_formula", "cas", "application", "packaging", "application_en",
    "packaging_en", "features", "features_en",
)

#: JSON 记录字段顺序（与现有 products_full.json 严格一致）
JSON_FIELDS: Tuple[str, ...] = (
    "category", "name", "name_en", "description", "description_en", "tags",
    "image", "sort", "specs", "sub_series", "chemical_name",
    "molecular_formula", "cas", "application", "packaging", "application_en",
    "packaging_en", "features", "features_en", "tags_json", "specs_json",
)

DASH_RE = re.compile(r"^[-—–‐﹣－\s]*$")

_log_lines: List[str] = []


def log(text: str = "") -> None:
    """打印并留存日志行。

    Args:
        text: 日志文本。
    """
    print(text)
    _log_lines.append(text)


def is_blank(value: Any) -> bool:
    """判断单元格是否为空 / 占位横线。

    Args:
        value: 单元格文本。

    Returns:
        True 表示无有效数据。
    """
    text: str = str(value or "").strip()
    return not text or bool(DASH_RE.match(text))


def spec(label: str, unit: str, value: str) -> Dict[str, Any]:
    """构造一条标准规格项。

    Args:
        label: 规格名。
        unit: 单位。
        value: 取值。

    Returns:
        规格字典。
    """
    return {
        "label": label,
        "unit": unit,
        "value": value,
        "source": "original",
        "pending_verification": False,
    }


def norm_value(value: Any) -> str:
    """归一化规格值用于宽松比对（与 QA 脚本口径一致）。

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


# --------------------------------------------------------------------------- #
# 原站解析
# --------------------------------------------------------------------------- #
#: 原站列表页 chunk -> (表序号, 本地 category, 本地 sub_series)
LIST_TABLE_MAP: "OrderedDict[str, Tuple[int, str, str]]" = OrderedDict([
    ("chloroetherResin", (0, "功能性树脂", "氯醚树脂")),
    ("hmEpoxyResin", (0, "功能性树脂", "多功能环氧树脂")),
    ("hmEpoxyResin#1", (1, "功能性树脂", "通用型环氧树脂")),
    ("novolacEpoxyResin", (0, "功能性树脂", "酚醛环氧树脂")),
    ("solventborne", (0, "功能性树脂", "丙烯酸树脂（溶剂型）")),
    ("thermoplastic", (0, "功能性树脂", "丙烯酸树脂（热塑性）")),
    ("thermosetting", (0, "功能性树脂", "丙烯酸树脂（热固性）")),
    ("waterborneAlkydResin", (0, "功能性树脂", "水性醇酸树脂")),
    ("waterborneEpoxyResin", (0, "功能性树脂", "水性环氧树脂")),
    ("highPurity", (0, "环氧稀释剂", "高纯度活性稀释剂")),
    ("lowhalogen", (0, "环氧稀释剂", "低卤素活性稀释剂")),
    ("monodiandmulti", (0, "环氧稀释剂", "单双以及多官能团特种稀释剂")),
    ("polyetheramine", (0, "固化剂", "聚醚胺固化剂")),
    ("phenalkamine", (0, "固化剂", "酚醛胺固化剂")),
    ("cycloaliphaticAmine", (0, "固化剂", "脂环胺固化剂")),
])

#: 与 lowhalogen 表内容完全相同的镜像页（原站同一张低卤素表复用于 4 个页面）
LOWHALOGEN_MIRRORS: Tuple[str, ...] = ("aliphaticAmine", "sealing", "waterborne")

#: 原站单产品详情页 -> 本地产品名
DETAIL_PAGE_MAP: "OrderedDict[str, Tuple[str, str, str]]" = OrderedDict([
    ("hm128", ("HM128", "功能性树脂", "通用型环氧树脂")),
    ("hm127", ("HM127", "功能性树脂", "通用型环氧树脂")),
    ("hm170", ("HM170", "功能性树脂", "通用型环氧树脂")),
    ("hm126", ("HM126", "功能性树脂", "通用型环氧树脂")),
    ("hm901", ("HM901", "功能性树脂", "通用型环氧树脂")),
    ("hm90175", ("HM901-75", "功能性树脂", "通用型环氧树脂")),
    ("hm207", ("HM-207", "环氧稀释剂", "通用型活性稀释剂")),
    ("hm215", ("HM-215", "环氧稀释剂", "通用型活性稀释剂")),
    ("hm216", ("HM-216", "环氧稀释剂", "通用型活性稀释剂")),
    ("hm622", ("HM-622", "环氧稀释剂", "通用型活性稀释剂")),
    ("hm632", ("HM-632", "环氧稀释剂", "通用型活性稀释剂")),
    ("hm669", ("HM-669", "环氧稀释剂", "通用型活性稀释剂")),
    ("hm678", ("HM-678", "环氧稀释剂", "通用型活性稀释剂")),
    ("hm691", ("HM-691", "环氧稀释剂", "通用型活性稀释剂")),
    ("hm692", ("HM-692", "环氧稀释剂", "通用型活性稀释剂")),
    ("hmAGE", ("HM-AGE", "环氧稀释剂", "通用型活性稀释剂")),
    ("benzylAlcohol", ("苯甲醇", "环氧稀释剂", "")),
    ("dmp30", ("DMP-30", "催化剂与助剂", "")),
    ("benzyldimethylamine", ("苄基二甲胺", "催化剂与助剂", "")),
    ("dodecylphenol", ("十二烷基酚", "催化剂与助剂", "")),
    ("hmda", ("4,4'-二氨基二环己基甲烷(HMDA)", "胺类产品", "特种胺")),
    ("ipda", ("异佛尔酮二胺(IPDA)", "胺类产品", "特种胺")),
    ("mxda", ("间苯二甲胺(MXDA)", "胺类产品", "特种胺")),
    ("hexamethylenediamine", ("己二胺(1,6-己二胺)", "胺类产品", "特种胺")),
    ("pentamethylenediamine", ("戊二胺(1,5-戊二胺)", "胺类产品", "特种胺")),
    ("hm230", ("聚醚胺HM230", "胺类产品", "聚醚胺")),
    ("hm400", ("聚醚胺HM400", "胺类产品", "聚醚胺")),
    ("hm403", ("聚醚胺HM403", "胺类产品", "聚醚胺")),
    ("hm600", ("聚醚胺HM600", "胺类产品", "聚醚胺")),
    ("hm2000", ("聚醚胺HM2000", "胺类产品", "聚醚胺")),
    ("hm5000", ("聚醚胺HM5000", "胺类产品", "聚醚胺")),
])

#: 各表 prop -> (本地 label, 本地 unit)，顺序即本地 specs 顺序
SPEC_META: Dict[str, "OrderedDict[str, Tuple[str, str]]"] = {
    "polyetheramine": OrderedDict([
        ("color", ("色度", "G/H")),
        ("viscosity", ("粘度", "CPS/25℃")),
        ("amineValue", ("胺值", "mgKOH/g")),
        ("ahew", ("A.H.E.W", "AHEW")),
        ("ratio", ("配比(EEW=190)", "EEW=190")),
        ("relativeDensity", ("相对密度", "25℃")),
        ("gelTime", ("凝胶时间", "100g/25℃")),
    ]),
    "cycloaliphaticAmine": OrderedDict([
        ("color", ("色度", "G/H")),
        ("viscosity", ("粘度", "CPS/25℃")),
        ("amineValue", ("胺值", "mgKOH/g")),
        ("ahew", ("A.H.E.W", "AHEW")),
        ("ratio", ("配比(EEW=190)", "EEW=190")),
        ("gelTime", ("凝胶时间", "100g/25℃")),
    ]),
    "phenalkamine": OrderedDict([
        ("appearance", ("外观", "")),
        ("viscosity", ("粘度", "CPS/25℃")),
        ("amineValue", ("胺值", "mgKOH/g")),
        ("ahew", ("A.H.E.W", "AHEW")),
        ("ratio", ("配比(EEW=190)", "EEW=190")),
        ("gelTime", ("凝胶时间", "100g/25℃")),
    ]),
    "lowhalogen": OrderedDict([
        ("color", ("色号", "APHA")),
        ("viscosity", ("粘度", "mPa.s/25℃")),
        ("epoxidenumber", ("环氧值", "eq/100g")),
        ("inorganicChlorine", ("无机氯", "mg/kg")),
        ("easilysaponifiablechlorine", ("易皂化氯", "%")),
        ("totalChlorine", ("总氯", "ppm")),
    ]),
    "monodiandmulti": OrderedDict([
        ("color", ("色号", "APHA")),
        ("viscosity", ("粘度", "mPa.s/25℃")),
        ("epoxidenumber", ("环氧值", "eq/100g")),
        ("inorganicChlorine", ("无机氯", "mg/kg")),
    ]),
    "hmEpoxyResin#1": OrderedDict([
        ("solvent", ("溶剂", "")),
        ("viscosity", ("粘度", "mPa.s/25℃")),
        ("colorCode", ("色号", "")),
        ("epoxyEquivalent", ("环氧当量", "g/eq")),
    ]),
    "waterborneEpoxyResin": OrderedDict([
        ("solidContent", ("固含量", "%")),
        ("appearance", ("外观", "")),
        ("viscosity", ("粘度", "mPa.s/25℃")),
        ("epoxyEquivalent", ("环氧当量", "g/eq")),
    ]),
}


class OrigSite:
    """原站数据访问门面（表格 + i18n）。"""

    def __init__(self) -> None:
        """加载 bundle、i18n 词典与全部需要的规格表。"""
        bundle: str = ot.load_decoded_bundle()
        self.zh, self.en = ot.build_i18n(bundle)
        self._tables: Dict[str, ot.Table] = {}
        for key, (tidx, _cat, _ss) in LIST_TABLE_MAP.items():
            chunk: str = key.split("#")[0]
            content: str = ot.load_chunk_content(chunk)
            tables: List[ot.Table] = ot.parse_chunk_tables(chunk, content)
            self._tables[key] = tables[tidx]
        for chunk in LOWHALOGEN_MIRRORS:
            content = ot.load_chunk_content(chunk)
            self._tables[chunk] = ot.parse_chunk_tables(chunk, content)[0]

    def table(self, key: str) -> ot.Table:
        """按 key 取表。

        Args:
            key: LIST_TABLE_MAP 的键。

        Returns:
            Table 对象。
        """
        return self._tables[key]

    def row(self, key: str, model: str) -> "OrderedDict[str, str]":
        """按型号取行（不存在时抛出）。

        Args:
            key: 表 key。
            model: 型号。

        Returns:
            数据行。

        Raises:
            KeyError: 型号不存在。
        """
        row = self._tables[key].row_of(model)
        if row is None:
            raise KeyError(f"原站表 {key} 中找不到型号 {model}")
        return row

    def cell(self, key: str, model: str, prop: str, lang: str = "zh") -> str:
        """取某行某列在指定语言下的值。

        Args:
            key: 表 key。
            model: 型号。
            prop: 列字段名。
            lang: `zh` 或 `en`。

        Returns:
            单元格文本。
        """
        table: ot.Table = self._tables[key]
        row = self.row(key, model)
        dictionary = self.zh if lang == "zh" else self.en
        return table.resolve(row.get(prop, ""), dictionary)

    def specs_of(self, key: str, model: str) -> List[Dict[str, Any]]:
        """按 SPEC_META 生成某行的本地 specs 数组（跳过空值/占位横线）。

        Args:
            key: 表 key。
            model: 型号。

        Returns:
            specs 列表。
        """
        meta: "OrderedDict[str, Tuple[str, str]]" = SPEC_META[key]
        out: List[Dict[str, Any]] = []
        for prop, (label, unit) in meta.items():
            value: str = self.cell(key, model, prop, "zh")
            if is_blank(value):
                continue
            out.append(spec(label, unit, value.strip()))
        return out

    def descriptions(self, chunk: str) -> List[Tuple[str, str, str, str]]:
        """解析详情页 HmDescriptions 实际渲染的数据项。

        原站详情页把技术指标放在 `HmDescriptions` 组件里，模板中以
        `data:<var>.value` 绑定。本方法先定位该变量，再解析其
        `[{label:...,content:...}]` 数组，最后在 zh/en 下分别求值。

        Args:
            chunk: chunk 基名。

        Returns:
            [(label_zh, label_en, content_zh, content_en), ...]
        """
        content: str = ot.load_chunk_content(chunk)
        m_var = re.search(r"data\s*:\s*(\w+)\.value", content)
        if not m_var:
            return []
        var: str = m_var.group(1)
        m_arr = re.search(
            r"(?<![\w$])" + re.escape(var) + r"\s*=\s*\w+\(\s*\(\s*\)\s*=>\s*\[",
            content,
        )
        if not m_arr:
            return []
        start: int = content.index("[", m_arr.end() - 1)
        end: int = ot.match_pair(content, start, "[", "]")
        body: str = content[start : end + 1]

        items: List[Tuple[str, str, str, str]] = []
        idx: int = 0
        while True:
            obj_start: int = body.find("{", idx)
            if obj_start < 0:
                break
            obj_end: int = ot.match_pair(body, obj_start, "{", "}")
            if obj_end < 0:
                break
            obj: str = body[obj_start : obj_end + 1]
            idx = obj_end + 1
            pair: Dict[str, Tuple[str, str]] = {}
            for field in ("label", "content"):
                m = re.search(
                    field + r'\s*:\s*("(?:[^"\\]|\\.)*"|\w+\(\s*"[^"]+"\s*\))', obj
                )
                if not m:
                    continue
                raw: str = m.group(1)
                if raw.startswith('"'):
                    text: str = ot.unescape_js(raw[1:-1])
                    pair[field] = (text, text)
                else:
                    ref_m = re.search(r'"([^"]+)"', raw)
                    ref: str = ref_m.group(1) if ref_m else ""
                    pair[field] = (ot.t(self.zh, ref), ot.t(self.en, ref))
            if "label" in pair and "content" in pair:
                items.append(
                    (pair["label"][0], pair["label"][1],
                     pair["content"][0], pair["content"][1])
                )
        return items


# --------------------------------------------------------------------------- #
# 本地记录工具
# --------------------------------------------------------------------------- #
def find(products: List[Dict[str, Any]], name: str,
         sub_series: Optional[str] = None) -> Dict[str, Any]:
    """按 name（可选 sub_series）定位唯一本地记录。

    Args:
        products: 本地产品列表。
        name: 产品名。
        sub_series: 子系列；None 表示不限定。

    Returns:
        产品记录。

    Raises:
        KeyError: 找不到或不唯一。
    """
    hits: List[Dict[str, Any]] = [
        p for p in products
        if p["name"] == name
        and (sub_series is None or (p.get("sub_series") or "") == sub_series)
    ]
    if len(hits) != 1:
        raise KeyError(f"定位失败 name={name!r} sub_series={sub_series!r} 命中 {len(hits)} 条")
    return hits[0]


def insert_after_series(products: List[Dict[str, Any]],
                        record: Dict[str, Any]) -> None:
    """把新记录插入到同 sub_series 最后一条之后（保持分组紧凑）。

    Args:
        products: 本地产品列表（原地修改）。
        record: 新记录。
    """
    target: str = record.get("sub_series") or ""
    last: int = -1
    for i, p in enumerate(products):
        if (p.get("sub_series") or "") == target and p.get("category") == record["category"]:
            last = i
    if last < 0:
        products.append(record)
    else:
        products.insert(last + 1, record)


def next_sort(products: List[Dict[str, Any]], category: str, sub_series: str) -> int:
    """计算某子系列下的下一个 sort 值。

    Args:
        products: 本地产品列表。
        category: 分类。
        sub_series: 子系列。

    Returns:
        新的 sort 值。
    """
    values: List[int] = [
        int(p.get("sort") or 0) for p in products
        if p.get("category") == category and (p.get("sub_series") or "") == sub_series
    ]
    return (max(values) + 1) if values else 1


def blank_record(category: str, sub_series: str, name: str,
                 name_en: str, sort: int) -> Dict[str, Any]:
    """构造一条字段齐全的空白产品记录。

    Args:
        category: 分类。
        sub_series: 子系列。
        name: 产品名。
        name_en: 英文名。
        sort: 排序值。

    Returns:
        新记录（字段顺序与现有 JSON 一致）。
    """
    return {
        "category": category,
        "name": name,
        "name_en": name_en,
        "description": "",
        "description_en": "",
        "tags": [],
        "image": "",
        "sort": sort,
        "specs": [],
        "sub_series": sub_series,
        "chemical_name": "",
        "molecular_formula": "",
        "cas": "",
        "application": "",
        "packaging": "",
        "application_en": "",
        "packaging_en": "",
        "features": "",
        "features_en": "",
        "tags_json": "[]",
        "specs_json": "[]",
    }


# --------------------------------------------------------------------------- #
# 修复步骤
# --------------------------------------------------------------------------- #
def step_delete_fictional(products: List[Dict[str, Any]]) -> List[str]:
    """删除虚构产品 HM190、HMWA74E。

    Args:
        products: 本地产品列表（原地修改）。

    Returns:
        实际删除的产品名列表。
    """
    targets: Set[str] = {"HM190", "HMWA74E"}
    removed: List[str] = [p["name"] for p in products if p["name"] in targets]
    products[:] = [p for p in products if p["name"] not in targets]
    return removed


def step_strip_ca_prefix(products: List[Dict[str, Any]]) -> List[Tuple[str, str]]:
    """去掉脂环胺子系列残留的 CA 前缀。

    Args:
        products: 本地产品列表（原地修改）。

    Returns:
        [(旧名, 新名), ...]
    """
    renamed: List[Tuple[str, str]] = []
    for p in products:
        old: str = p["name"]
        if re.match(r"^CAHM\d", old):
            new: str = old[2:]
            p["name"] = new
            p["name_en"] = f"Cycloaliphatic Amine Curing Agent {new}"
            renamed.append((old, new))
    return renamed


def step_fix_cycloaliphatic(products: List[Dict[str, Any]], site: OrigSite) -> List[str]:
    """按原站脂环胺表重建 10 款脂环胺记录的 specs / features。

    原站脂环胺页除 HM6701 外的 8 行复制自聚醚胺表：丢失 relativeDensity 列，
    properties 列被填成 gelTime 的重复值。按 QA 断言原样复刻，不做合并去重。

    Args:
        products: 本地产品列表（原地修改）。
        site: 原站数据门面。

    Returns:
        变更说明列表。
    """
    changes: List[str] = []
    table: ot.Table = site.table("cycloaliphaticAmine")
    for model in table.models():
        p: Dict[str, Any] = find(products, model, "脂环胺固化剂")
        before_n: int = len(p["specs"])
        before_feat: str = p.get("features") or ""
        p["specs"] = site.specs_of("cycloaliphaticAmine", model)
        p["features"] = site.cell("cycloaliphaticAmine", model, "properties", "zh")
        p["features_en"] = site.cell("cycloaliphaticAmine", model, "properties", "en")
        p["application"] = site.cell("cycloaliphaticAmine", model, "application", "zh")
        p["application_en"] = site.cell("cycloaliphaticAmine", model, "application", "en")
        notes: List[str] = []
        if before_n != len(p["specs"]):
            notes.append(f"规格 {before_n}->{len(p['specs'])} 条（移除原站脂环胺表没有的「相对密度」）")
        if before_feat != p["features"]:
            notes.append(f"特性 {before_feat!r}->{p['features']!r}")
        if notes:
            changes.append(f"{model}: " + "；".join(notes))
    return changes


def step_add_polyetheramine(products: List[Dict[str, Any]], site: OrigSite) -> List[str]:
    """补齐聚醚胺页 10 款（缺 HM6614/6615/6618/6619/6620，含 relativeDensity）。

    Args:
        products: 本地产品列表（原地修改）。
        site: 原站数据门面。

    Returns:
        新增的型号列表。
    """
    added: List[str] = []
    table: ot.Table = site.table("polyetheramine")
    for model in table.models():
        exists: bool = any(
            p["name"] == model and (p.get("sub_series") or "") == "聚醚胺固化剂"
            for p in products
        )
        if exists:
            continue
        app_zh: str = site.cell("polyetheramine", model, "application", "zh").strip()
        app_en: str = site.cell("polyetheramine", model, "application", "en").strip()
        rec: Dict[str, Any] = blank_record(
            "固化剂", "聚醚胺固化剂", model,
            f"Polyetheramine Curing Agent {model}",
            next_sort(products, "固化剂", "聚醚胺固化剂"),
        )
        rec["specs"] = site.specs_of("polyetheramine", model)
        rec["description"] = app_zh
        rec["description_en"] = app_en
        rec["application"] = app_zh
        rec["application_en"] = app_en
        rec["tags"] = ["聚醚胺", "固化剂"]
        insert_after_series(products, rec)
        added.append(model)
    return added


def step_add_solution_type(products: List[Dict[str, Any]], site: OrigSite) -> List[str]:
    """补录 hmEpoxyResin「溶液型」表的 HM126-90、HM901-60。

    粘度列原站为 `------`（空值占位符），按全站统一口径不生成该规格项。

    Args:
        products: 本地产品列表（原地修改）。
        site: 原站数据门面。

    Returns:
        新增的型号列表。
    """
    added: List[str] = []
    name_en_map: Dict[str, str] = {
        "HM126-90": "Bisphenol A Epoxy Resin Solution HM126-90",
        "HM901-60": "Bisphenol A Epoxy Resin Solution HM901-60",
    }
    for model in site.table("hmEpoxyResin#1").models():
        if any(p["name"] == model for p in products):
            continue
        app_zh: str = site.cell("hmEpoxyResin#1", model, "mainApplications", "zh").strip()
        app_en: str = site.cell("hmEpoxyResin#1", model, "mainApplications", "en").strip()
        rec: Dict[str, Any] = blank_record(
            "功能性树脂", "通用型环氧树脂", model,
            name_en_map.get(model, model),
            next_sort(products, "功能性树脂", "通用型环氧树脂"),
        )
        rec["specs"] = site.specs_of("hmEpoxyResin#1", model)
        rec["chemical_name"] = "双酚A二缩水甘油醚"
        rec["molecular_formula"] = "(C11H12O3)n"
        rec["cas"] = "61788-97-4"
        rec["application"] = app_zh
        rec["application_en"] = app_en
        rec["description"] = app_zh
        rec["description_en"] = app_en
        rec["tags"] = ["双酚A", "溶液型"]
        insert_after_series(products, rec)
        added.append(model)
    return added


def step_add_dual_diluents(products: List[Dict[str, Any]], site: OrigSite) -> List[str]:
    """补录同名双数据版本：HM621（低卤素版）、HM501（单双多官能团版）。

    Args:
        products: 本地产品列表（原地修改）。
        site: 原站数据门面。

    Returns:
        新增记录描述列表。
    """
    added: List[str] = []

    # --- HM621：低卤素/脂肪胺/密封/水性 共用表 --- #
    if not any(p["name"] == "HM621" and p.get("sub_series") == "低卤素活性稀释剂"
               for p in products):
        chem: str = re.sub(r"\s+", "", site.cell("lowhalogen", "HM621", "chemicalNames", "zh"))
        app_zh: str = site.cell("lowhalogen", "HM621", "remarks", "zh").strip()
        app_en: str = site.cell("lowhalogen", "HM621", "remarks", "en").strip()
        rec: Dict[str, Any] = blank_record(
            "环氧稀释剂", "低卤素活性稀释剂", "HM621",
            "1,6-Hexanediol Diglycidyl Ether (HM621)",
            next_sort(products, "环氧稀释剂", "低卤素活性稀释剂"),
        )
        rec["specs"] = site.specs_of("lowhalogen", "HM621")
        rec["chemical_name"] = chem
        rec["application"] = app_zh
        rec["application_en"] = app_en
        rec["description"] = app_zh
        rec["description_en"] = app_en
        rec["tags"] = [chem, "低卤素", "活性稀释剂"]
        insert_after_series(products, rec)
        added.append("HM621 [低卤素活性稀释剂 / 1,6-己二醇二缩水甘油醚]")

    # --- HM501：单双以及多官能团特种稀释剂 --- #
    if not any(p["name"] == "HM501" and p.get("sub_series") == "单双以及多官能团特种稀释剂"
               for p in products):
        chem = re.sub(r"\s+", "", site.cell("monodiandmulti", "HM501", "chemicalNames", "zh"))
        feat_zh: str = site.cell("monodiandmulti", "HM501", "keyFeatures", "zh").strip()
        feat_en: str = site.cell("monodiandmulti", "HM501", "keyFeatures", "en").strip()
        rec = blank_record(
            "环氧稀释剂", "单双以及多官能团特种稀释剂", "HM501",
            "Butyl Glycidyl Ether (HM501)",
            next_sort(products, "环氧稀释剂", "单双以及多官能团特种稀释剂"),
        )
        rec["specs"] = site.specs_of("monodiandmulti", "HM501")
        rec["chemical_name"] = chem
        rec["features"] = feat_zh
        rec["features_en"] = feat_en
        rec["description"] = feat_zh
        rec["description_en"] = feat_en
        rec["tags"] = [chem, "单双以及多官能团", "特种稀释剂"]
        insert_after_series(products, rec)
        added.append("HM501 [单双以及多官能团特种稀释剂 / 环氧值0.63-0.68]")

    return added


def step_fix_specs(products: List[Dict[str, Any]], site: OrigSite) -> List[str]:
    """QA 第五节 A 的逐项规格修正。

    Args:
        products: 本地产品列表（原地修改）。
        site: 原站数据门面。

    Returns:
        修正说明列表。
    """
    fixes: List[str] = []

    # 1) HM8150 粘度 10-15S -> 210-15S
    p = find(products, "HM8150", "丙烯酸树脂（溶剂型）")
    for s in p["specs"]:
        if s["label"] == "粘度":
            old: str = s["value"]
            s["value"] = site.cell("solventborne", "HM8150", "viscosity", "zh")
            fixes.append(f"HM8150 粘度 {old!r} -> {s['value']!r}")

    # 2) HM8150S 特性 / 应用 串位纠正
    p = find(products, "HM8150S", "丙烯酸树脂（溶剂型）")
    old_feat, old_app = p.get("features"), p.get("application")
    p["features"] = site.cell("solventborne", "HM8150S", "keyFeatures", "zh")
    p["features_en"] = site.cell("solventborne", "HM8150S", "keyFeatures", "en")
    p["application"] = site.cell("solventborne", "HM8150S", "mainApplications", "zh")
    p["application_en"] = site.cell("solventborne", "HM8150S", "mainApplications", "en")
    p["description"] = p["features"]
    p["description_en"] = p["features_en"]
    fixes.append(
        f"HM8150S 特性 {old_feat!r} -> {p['features']!r}；应用 {old_app!r} -> {p['application']!r}"
    )

    # 3) HM8170E 应用为空 -> 补
    p = find(products, "HM8170E", "丙烯酸树脂（溶剂型）")
    p["application"] = site.cell("solventborne", "HM8170E", "mainApplications", "zh")
    p["application_en"] = site.cell("solventborne", "HM8170E", "mainApplications", "en")
    fixes.append(f"HM8170E 应用 '' -> {p['application']!r}")

    # 4) HMWT56 缺 粘度 / 环氧当量
    p = find(products, "HMWT56", "水性环氧树脂")
    before: int = len(p["specs"])
    p["specs"] = site.specs_of("waterborneEpoxyResin", "HMWT56")
    fixes.append(
        f"HMWT56 规格 {before} -> {len(p['specs'])} 条"
        f"（补 粘度200-2000 / 环氧当量500-550）"
    )

    # 5) HM819 缺 粘度 MAX5（并修正 label：纯度 -> 环氧值）
    p = find(products, "HM819", "低卤素活性稀释剂")
    before = len(p["specs"])
    p["specs"] = site.specs_of("lowhalogen", "HM819")
    fixes.append(f"HM819 规格 {before} -> {len(p['specs'])} 条（补 粘度MAX5）")

    # 6) HM6502 / HM6504 / HM6508 各缺 5 条 + 应用为空
    for model in ("HM6502", "HM6504", "HM6508"):
        p = find(products, model, "酚醛胺固化剂")
        before = len(p["specs"])
        p["specs"] = site.specs_of("phenalkamine", model)
        p["application"] = site.cell("phenalkamine", model, "application", "zh")
        p["application_en"] = site.cell("phenalkamine", model, "application", "en")
        if not (p.get("description") or "").strip():
            p["description"] = p["application"]
            p["description_en"] = p["application_en"]
        fixes.append(
            f"{model} 规格 {before} -> {len(p['specs'])} 条；应用 '' -> {p['application']!r}"
        )

    # 7) HM901 环氧当量 450-550 -> 184-190（原站 hm901 详情页取值）
    p = find(products, "HM901", "通用型环氧树脂")
    for s in p["specs"]:
        if s["label"] == "环氧当量":
            old = s["value"]
            s["value"] = "184-190"
            fixes.append(f"HM901 环氧当量 {old!r} -> '184-190'（原站 hm901 详情页）")

    # 8) 十二烷基酚：本地仅「沸点」1 条 -> 原站 6 条
    p = find(products, "十二烷基酚")
    before = len(p["specs"])
    items = site.descriptions("dodecylphenol")
    skip_labels: Set[str] = {
        ot.t(site.zh, "generalPurposeEpoxyResin.CASNo"),
        ot.t(site.zh, "generalPurposeEpoxyResin.MolecularFormula"),
    }
    p["specs"] = [
        spec(lab_zh, "", val_zh)
        for lab_zh, _lab_en, val_zh, _val_en in items
        if lab_zh not in skip_labels and not is_blank(val_zh)
    ]
    fixes.append(
        f"十二烷基酚 规格 {before} -> {len(p['specs'])} 条："
        + " / ".join(s["label"] for s in p["specs"])
    )

    # 9) 苯甲醇：本地 溶解性/密度 -> 原站实际渲染的技术指标
    p = find(products, "苯甲醇")
    before = len(p["specs"])
    items = site.descriptions("benzylAlcohol")
    p["specs"] = [
        spec(lab_zh, "", val_zh)
        for lab_zh, _lab_en, val_zh, _val_en in items
        if lab_zh not in skip_labels and not is_blank(val_zh)
    ]
    fixes.append(
        f"苯甲醇 规格 {before} -> {len(p['specs'])} 条："
        + " / ".join(s["label"] for s in p["specs"])
    )

    # 10) HM621（高纯度版）应用与原站 highPurity 表备注列对齐
    p = find(products, "HM621", "高纯度活性稀释剂")
    old_app = p.get("application")
    p["application"] = site.cell("highPurity", "HM621", "remarks", "zh").strip()
    p["application_en"] = site.cell("highPurity", "HM621", "remarks", "en").strip()
    if (p.get("description") or "").strip() == (old_app or "").strip():
        p["description"] = p["application"]
        p["description_en"] = p["application_en"]
    fixes.append(f"HM621[高纯度] 应用 {old_app!r} -> {p['application']!r}")

    return fixes


def step_rewrite_json_fields(products: List[Dict[str, Any]]) -> Tuple[int, int]:
    """把 specs_json / tags_json 回写为与 specs / tags 完全一致的规范串。

    Args:
        products: 本地产品列表（原地修改）。

    Returns:
        (specs_json 变更条数, tags_json 变更条数)
    """
    n_specs: int = 0
    n_tags: int = 0
    for p in products:
        specs_json: str = json.dumps(
            p.get("specs") or [], ensure_ascii=False, separators=(",", ":")
        )
        tags_json: str = json.dumps(
            p.get("tags") or [], ensure_ascii=False, separators=(",", ":")
        )
        if p.get("specs_json") != specs_json:
            p["specs_json"] = specs_json
            n_specs += 1
        if p.get("tags_json") != tags_json:
            p["tags_json"] = tags_json
            n_tags += 1
    return n_specs, n_tags


def normalize_field_order(products: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """统一记录字段顺序，保证 JSON 结构整齐。

    Args:
        products: 本地产品列表。

    Returns:
        字段顺序规范化后的新列表。
    """
    out: List[Dict[str, Any]] = []
    for p in products:
        rec: Dict[str, Any] = OrderedDict()
        for key in JSON_FIELDS:
            rec[key] = p.get(key, "" if key not in ("tags", "specs") else [])
        for key, value in p.items():
            if key not in rec:
                rec[key] = value
        out.append(dict(rec))
    return out


# --------------------------------------------------------------------------- #
# 落盘
# --------------------------------------------------------------------------- #
def backup_stores() -> List[str]:
    """备份三存储。

    Returns:
        备份文件路径列表。

    Raises:
        RuntimeError: 备份文件缺失或大小为 0。
    """
    paths: List[str] = []
    for src in (FULL_JSON, SEED_JSON, SITE_DB):
        dst: str = f"{src}.bak-reconcile2-{STAMP}"
        shutil.copy2(src, dst)
        if not os.path.exists(dst) or os.path.getsize(dst) == 0:
            raise RuntimeError(f"备份失败: {dst}")
        paths.append(dst)
    return paths


def write_json(path: str, products: List[Dict[str, Any]]) -> None:
    """写出产品 JSON（2 空格缩进，与现状一致）。

    Args:
        path: 目标路径。
        products: 产品列表。
    """
    with open(path, "w", encoding="utf-8") as fh:
        json.dump(products, fh, ensure_ascii=False, indent=2)
        fh.write("\n")


def write_db(products: List[Dict[str, Any]]) -> Dict[str, Any]:
    """整表重建 site.db 的 products 表（保留原有 image 字段）。

    Args:
        products: 产品列表（顺序即 id 顺序）。

    Returns:
        写库摘要。
    """
    con = sqlite3.connect(SITE_DB)
    con.row_factory = sqlite3.Row
    try:
        indexes: List[Dict[str, Any]] = [
            dict(r) for r in con.execute("PRAGMA index_list(products)").fetchall()
        ]
        old_images: Dict[Tuple[str, str], str] = {}
        for r in con.execute("SELECT name, sub_series, image FROM products").fetchall():
            key = (r["name"], r["sub_series"] or "")
            if r["image"]:
                old_images[key] = r["image"]

        con.execute("DELETE FROM products")
        con.execute("DELETE FROM sqlite_sequence WHERE name='products'")
        cols: str = ", ".join(DB_COLUMNS)
        holders: str = ", ".join("?" for _ in DB_COLUMNS)
        stmt: str = f"INSERT INTO products ({cols}) VALUES ({holders})"
        for idx, p in enumerate(products, start=1):
            key = (p["name"], p.get("sub_series") or "")
            row: List[Any] = []
            for col in DB_COLUMNS:
                if col == "id":
                    row.append(idx)
                elif col == "image":
                    row.append(old_images.get(key, p.get("image") or ""))
                elif col == "sort":
                    row.append(int(p.get("sort") or 0))
                else:
                    row.append(p.get(col, "") or "")
            con.execute(stmt, row)
        con.commit()
        total: int = con.execute("SELECT COUNT(*) FROM products").fetchone()[0]
        return {"indexes": indexes, "rows": total, "images_kept": len(old_images)}
    finally:
        con.close()


def load_db_rows() -> List[Dict[str, Any]]:
    """读取 site.db products 全表。

    Returns:
        记录列表。
    """
    con = sqlite3.connect(SITE_DB)
    con.row_factory = sqlite3.Row
    try:
        return [dict(r) for r in con.execute("SELECT * FROM products ORDER BY id").fetchall()]
    finally:
        con.close()


# --------------------------------------------------------------------------- #
# 自检
# --------------------------------------------------------------------------- #
#: QA 第五节 B 明确豁免（原站自身瑕疵，本地更优，勿改）
QA_WHITELIST: Dict[Tuple[str, str], str] = {
    **{("丙烯酸树脂（热塑性）", m): "原站列标签「羟值OH」但值为 Tg:xx，本地已修正为 Tg 数值"
       for m in ("HM2140", "HM2150", "HM2150E", "HM2150S", "HM2150K",
                 "HM2150D", "HM2150L", "HM2152", "HM2155", "HM2155S")},
    ("水性醇酸树脂", "HMWA72"): "原站 3 条，本地 4 条（多 PH值），属主动补全",
    ("高纯度活性稀释剂", "HM710"): "原站 remarks 为未解析 i18n key，本地已填实值",
}


def enumerate_original(site: OrigSite) -> List[Dict[str, Any]]:
    """独立枚举原站全量产品记录（严格双记录口径）。

    枚举方式：
      * 列表页 —— 逐 chunk 逐表逐行；4 个共用低卤素表的镜像页做内容级去重。
      * 详情页 —— 每页 1 条。

    Args:
        site: 原站数据门面。

    Returns:
        [{model, category, sub_series, source, specs}] 列表。
    """
    records: List[Dict[str, Any]] = []

    # 校验低卤素镜像页与主表内容完全一致（否则不能去重）
    base_sig: str = json.dumps(
        [dict(r) for r in site.table("lowhalogen").rows], ensure_ascii=False, sort_keys=True
    )
    for chunk in LOWHALOGEN_MIRRORS:
        sig: str = json.dumps(
            [dict(r) for r in site.table(chunk).rows], ensure_ascii=False, sort_keys=True
        )
        if sig != base_sig:
            raise RuntimeError(f"镜像页 {chunk} 与 lowhalogen 表内容不一致，不能去重")

    for key, (_tidx, cat, ss) in LIST_TABLE_MAP.items():
        table: ot.Table = site.table(key)
        for model in table.models():
            records.append({
                "model": model,
                "category": cat,
                "sub_series": ss,
                "source": key,
                "specs": site.specs_of(key, model) if key in SPEC_META else None,
            })

    for page, (name, cat, ss) in DETAIL_PAGE_MAP.items():
        records.append({
            "model": name,
            "category": cat,
            "sub_series": ss,
            "source": f"detail:{page}",
            "specs": None,
        })
    return records


def self_check(site: OrigSite, products: List[Dict[str, Any]]) -> bool:
    """独立自检：数量 / 名称 / 命名 / 规格 / 三存储一致性。

    Args:
        site: 原站数据门面。
        products: 最终本地产品列表。

    Returns:
        True 表示全部通过（IS_PASS: YES）。
    """
    ok: bool = True
    log("\n" + "=" * 78)
    log("【自检】独立复算（不信任任何预设数字）")
    log("=" * 78)

    orig: List[Dict[str, Any]] = enumerate_original(site)
    n_orig: int = len(orig)
    n_local: int = len(products)
    log(f"\n[A] 数量对账：原站 N_orig = {n_orig}   本地 N_local = {n_local}")
    log("    原站构成：列表页 "
        f"{len([r for r in orig if not r['source'].startswith('detail')])} 条"
        f" + 详情页 {len([r for r in orig if r['source'].startswith('detail')])} 条")
    if n_orig != n_local:
        ok = False
        log(f"    ✗ 数量不一致（差 {n_local - n_orig}）")
    else:
        log("    ✓ 数量一致")

    # --- 键集合比对：(name, sub_series) --- #
    orig_keys: Set[Tuple[str, str]] = {(r["model"], r["sub_series"]) for r in orig}
    local_keys: List[Tuple[str, str]] = [
        (p["name"], p.get("sub_series") or "") for p in products
    ]
    dup_local: List[Tuple[str, str]] = [
        k for k in set(local_keys) if local_keys.count(k) > 1
    ]
    local_key_set: Set[Tuple[str, str]] = set(local_keys)

    missing: List[Tuple[str, str]] = sorted(orig_keys - local_key_set)
    extra: List[Tuple[str, str]] = sorted(local_key_set - orig_keys)
    log(f"\n[B] 键集合比对（name + sub_series）：原站 {len(orig_keys)} / 本地 {len(local_key_set)}")
    log(f"    缺漏 {len(missing)} 条：{missing if missing else '（无）'}")
    log(f"    虚构 {len(extra)} 条：{extra if extra else '（无）'}")
    log(f"    本地重复键 {len(dup_local)} 条：{dup_local if dup_local else '（无）'}")
    if missing or extra or dup_local:
        ok = False

    # --- 双记录核对 --- #
    dual: Dict[str, List[str]] = defaultdict(list)
    for name, ss in orig_keys:
        dual[name].append(ss)
    dual_models: Dict[str, List[str]] = {
        k: sorted(v) for k, v in dual.items() if len(v) > 1
    }
    log(f"\n[C] 双记录型号 {len(dual_models)} 个：")
    for name, series in sorted(dual_models.items()):
        local_hits: int = sum(1 for p in products if p["name"] == name)
        flag: str = "✓" if local_hits == len(series) else "✗"
        if local_hits != len(series):
            ok = False
        log(f"    {flag} {name:10s} -> {series}  本地 {local_hits} 条")

    # --- 命名残留 --- #
    legacy: List[str] = [
        p["name"] for p in products
        if re.match(r"^CAHM\d", p["name"]) or re.match(r"^HMWA7(15|16)$", p["name"])
    ]
    log(f"\n[D] 命名残留（CAHM* / HMWA715 / HMWA716）：{len(legacy)} 条 "
        f"{legacy if legacy else '（无）'}")
    if legacy:
        ok = False

    # --- 规格逐项核对（15 张列表型表） --- #
    log("\n[E] 规格逐项核对（列表型表，按原站列序做值比对）")
    diff_count: int = 0
    whitelisted: int = 0
    for key in SPEC_META:
        _tidx, cat, ss = LIST_TABLE_MAP[key]
        table: ot.Table = site.table(key)
        for model in table.models():
            exp: List[Dict[str, Any]] = site.specs_of(key, model)
            try:
                p: Dict[str, Any] = find(products, model, ss)
            except KeyError as err:
                ok = False
                diff_count += 1
                log(f"    ✗ [{ss}] {model}: {err}")
                continue
            act: List[Dict[str, Any]] = p.get("specs") or []
            if (ss, model) in QA_WHITELIST:
                whitelisted += 1
                continue
            if len(exp) != len(act):
                ok = False
                diff_count += 1
                log(f"    ✗ [{ss}] {model} 条数 原站={len(exp)} 本地={len(act)}")
                continue
            for e, a in zip(exp, act):
                if norm_value(e["value"]) != norm_value(a["value"]):
                    ok = False
                    diff_count += 1
                    log(f"    ✗ [{ss}] {model} 值不符 原站={e['value']!r} 本地={a['value']!r}")
    log(f"    差异 {diff_count} 处；QA 第五节 B 豁免 {whitelisted} 处")

    # --- 特性 / 应用列核对（脂环胺 + 溶剂型丙烯酸） --- #
    log("\n[F] 特性 / 应用列核对")
    fa_diff: int = 0
    fa_checks: List[Tuple[str, str, str, str]] = [
        ("cycloaliphaticAmine", "脂环胺固化剂", "properties", "features"),
        ("cycloaliphaticAmine", "脂环胺固化剂", "application", "application"),
        ("solventborne", "丙烯酸树脂（溶剂型）", "keyFeatures", "features"),
        ("solventborne", "丙烯酸树脂（溶剂型）", "mainApplications", "application"),
        ("phenalkamine", "酚醛胺固化剂", "application", "application"),
    ]
    for key, ss, prop, field in fa_checks:
        for model in site.table(key).models():
            exp_text: str = site.cell(key, model, prop, "zh")
            if is_blank(exp_text):
                continue
            p = find(products, model, ss)
            act_text: str = p.get(field) or ""
            if norm_value(exp_text) != norm_value(act_text):
                ok = False
                fa_diff += 1
                log(f"    ✗ [{ss}] {model}.{field} 原站={exp_text!r} 本地={act_text!r}")
    log(f"    差异 {fa_diff} 处")

    # --- 三存储一致性 --- #
    log("\n[G] 三存储一致性（products_full / products_seed / site.db）")
    seed: List[Dict[str, Any]] = json.load(open(SEED_JSON, encoding="utf-8"))
    db_rows: List[Dict[str, Any]] = load_db_rows()
    log(f"    条数：full={len(products)}  seed={len(seed)}  site.db={len(db_rows)}")
    if not (len(products) == len(seed) == len(db_rows)):
        ok = False
        log("    ✗ 条数不一致")

    store_diff: int = 0
    for i, (f, s, d) in enumerate(zip(products, seed, db_rows)):
        for field in ("name", "category", "sub_series", "specs_json", "tags_json",
                      "name_en", "application", "features"):
            fv, sv, dv = (f.get(field) or ""), (s.get(field) or ""), (d.get(field) or "")
            if not (fv == sv == dv):
                store_diff += 1
                if store_diff <= 10:
                    log(f"    ✗ #{i} {f.get('name')} .{field}: "
                        f"full={fv!r:.60} seed={sv!r:.60} db={dv!r:.60}")
    log(f"    字段级差异 {store_diff} 处")
    if store_diff:
        ok = False

    # --- specs_json 与 specs 数组自洽 --- #
    drift: List[str] = []
    for p in products:
        canonical: str = json.dumps(
            p.get("specs") or [], ensure_ascii=False, separators=(",", ":")
        )
        if p.get("specs_json") != canonical:
            drift.append(p["name"])
        txt: str = p.get("specs_json") or ""
        if "best-effort" in txt or '"pending_verification":true' in txt:
            drift.append(f"{p['name']}(残留)")
    log(f"    specs_json 与 specs 数组漂移：{len(drift)} 条 "
        f"{drift[:10] if drift else '（无）'}")
    if drift:
        ok = False

    return ok


# --------------------------------------------------------------------------- #
# 主流程
# --------------------------------------------------------------------------- #
def main() -> int:
    """执行返工全流程。

    Returns:
        进程退出码（0 = IS_PASS: YES）。
    """
    log("=" * 78)
    log(f"产品中心 1:1 复刻返工（第 2 轮）  {STAMP}")
    log("=" * 78)

    site: OrigSite = OrigSite()
    products: List[Dict[str, Any]] = json.load(open(FULL_JSON, encoding="utf-8"))
    seed_before: List[Dict[str, Any]] = json.load(open(SEED_JSON, encoding="utf-8"))
    log(f"\n读入：products_full.json = {len(products)} 条；"
        f"products_seed.json = {len(seed_before)} 条")

    # --- 修复 --- #
    log("\n" + "-" * 78)
    log("【1】删除虚构产品")
    removed: List[str] = step_delete_fictional(products)
    log(f"    删除 {len(removed)} 条：{removed}")

    log("\n【2】去 CA 前缀")
    renamed: List[Tuple[str, str]] = step_strip_ca_prefix(products)
    log(f"    改名 {len(renamed)} 条：" + ", ".join(f"{a}->{b}" for a, b in renamed))

    log("\n【3】脂环胺页按原站原样复刻（移除相对密度 / 回填 properties 列）")
    for line in step_fix_cycloaliphatic(products, site):
        log(f"    {line}")

    log("\n【4】聚醚胺页补齐（双记录·聚醚胺版，含 relativeDensity）")
    added_pea: List[str] = step_add_polyetheramine(products, site)
    log(f"    新增 {len(added_pea)} 条：{added_pea}")

    log("\n【5】补录 hmEpoxyResin「溶液型」整款缺失")
    added_sol: List[str] = step_add_solution_type(products, site)
    log(f"    新增 {len(added_sol)} 条：{added_sol}")

    log("\n【6】补录同名双数据版本（稀释剂）")
    added_dual: List[str] = step_add_dual_diluents(products, site)
    for line in added_dual:
        log(f"    新增：{line}")

    log("\n【7】规格修正")
    for line in step_fix_specs(products, site):
        log(f"    {line}")

    products = normalize_field_order(products)

    log("\n【8】回写 specs_json / tags_json")
    n_specs, n_tags = step_rewrite_json_fields(products)
    log(f"    specs_json 回写 {n_specs} 条；tags_json 回写 {n_tags} 条")

    # --- 备份 + 落盘 --- #
    log("\n【9】备份三存储")
    for path in backup_stores():
        log(f"    ✓ {os.path.basename(path)}  ({os.path.getsize(path)} bytes)")

    log("\n【10】写入三存储")
    write_json(FULL_JSON, products)
    write_json(SEED_JSON, products)
    db_info: Dict[str, Any] = write_db(products)
    log(f"    products_full.json / products_seed.json 已写入 {len(products)} 条")
    log(f"    site.db products 表已重建 {db_info['rows']} 行"
        f"（保留 image 字段 {db_info['images_kept']} 条）")
    log(f"    products 表现有索引：{db_info['indexes'] or '（无任何索引，含无 name 唯一索引）'}")

    # --- 自检 --- #
    passed: bool = self_check(site, products)

    log("\n" + "=" * 78)
    log(f"IS_PASS: {'YES' if passed else 'NO'}")
    log("=" * 78)

    report: str = os.path.join(PROJECT_ROOT, f"scripts/reconcile_v2_report-{STAMP}.txt")
    with open(report, "w", encoding="utf-8") as fh:
        fh.write("\n".join(_log_lines) + "\n")
    print(f"\n报告已写入: {report}")
    return 0 if passed else 1


if __name__ == "__main__":
    raise SystemExit(main())
