#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""原站 hmnmt.com 规格表解析库（供补录 / 对比脚本复用）。

与 `compare_orig_vs_local.py` 的关系
------------------------------------
`compare_orig_vs_local.py` 用「全局 setdefault」把型号归属到首个出现的 chunk，
在多个 chunk 复用同一批型号（如 polyetheramine / cycloaliphaticAmine 都含
HM6611~HM6620；aliphaticAmine / lowhalogen / sealing / waterborne 共用同一张
低卤素表）时会发生**归属串台**，导致产品枚举失真。

本模块改为「按 chunk 逐张表解析」，保留：
  * 列定义（prop / i18n label key / 括号中的单位）
  * 数据行（字面量值 或 i18n 引用）
并在 zh / en 两套 i18n 词典下分别求值，从而得到与原站页面 1:1 的表格内容。

数据来源（均为本地缓存文件，不联网）：
  * /tmp/index_bundle.js —— 入口 bundle，含 zh/en i18n 语言包
  * /tmp/orig_all/*.js   —— 146 个页面 chunk，规格表硬编码其中

Author: 寇豆码 (software-engineer)
"""

from __future__ import annotations

import glob
import os
import re
from collections import OrderedDict
from typing import Dict, List, Optional, Tuple

# --------------------------------------------------------------------------- #
# 路径常量
# --------------------------------------------------------------------------- #
BUNDLE_PATH: str = "/tmp/index_bundle.js"
BUNDLE_DECODED_PATH: str = "/tmp/index_bundle_decoded.js"
CHUNK_DIR: str = "/tmp/orig_all"

CJK_RE = re.compile(r"[\u4e00-\u9fff]")


# --------------------------------------------------------------------------- #
# 基础工具
# --------------------------------------------------------------------------- #
def decode_unicode_escapes(text: str) -> str:
    """解码 JS 源码中的 \\uXXXX 转义，并正确合并 UTF-16 代理对。

    Args:
        text: 原始 JS 源码文本。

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


def load_decoded_bundle() -> str:
    """读取并解码入口 bundle（结果落盘缓存复用）。

    Returns:
        解码后的 bundle 全文。
    """
    if os.path.exists(BUNDLE_DECODED_PATH):
        fresh: bool = os.path.getmtime(BUNDLE_DECODED_PATH) >= os.path.getmtime(BUNDLE_PATH)
        if fresh and os.path.getsize(BUNDLE_DECODED_PATH) > 1024:
            with open(BUNDLE_DECODED_PATH, "r", encoding="utf-8") as fh:
                return fh.read()
    with open(BUNDLE_PATH, "r", encoding="utf-8", errors="replace") as fh:
        decoded: str = decode_unicode_escapes(fh.read())
    with open(BUNDLE_DECODED_PATH, "w", encoding="utf-8") as fh:
        fh.write(decoded)
    return decoded


def match_pair(text: str, start: int, open_ch: str, close_ch: str) -> int:
    """从 `start`（指向 open_ch）出发做配对扫描，跳过字符串字面量。

    Args:
        text: 源文本。
        start: 起始下标，必须指向 `open_ch`。
        open_ch: 开括号字符。
        close_ch: 闭括号字符。

    Returns:
        配对闭括号下标；未找到返回 -1。
    """
    depth: int = 0
    quote: str = ""
    i: int = start
    while i < len(text):
        ch: str = text[i]
        if quote:
            if ch == "\\":
                i += 2
                continue
            if ch == quote:
                quote = ""
        elif ch in ("\"", "'", "`"):
            quote = ch
        elif ch == open_ch:
            depth += 1
        elif ch == close_ch:
            depth -= 1
            if depth == 0:
                return i
        i += 1
    return -1


def unescape_js(value: str) -> str:
    """还原 JS 字符串字面量中的常见转义。

    Args:
        value: 字面量原文（不含引号）。

    Returns:
        还原后的文本。
    """
    return (
        value.replace('\\"', '"')
        .replace("\\'", "'")
        .replace("\\n", "\n")
        .replace("\\t", "\t")
        .replace("\\/", "/")
        .replace("\\\\", "\\")
    )


# --------------------------------------------------------------------------- #
# i18n 词典
# --------------------------------------------------------------------------- #
def parse_flat_kv(body: str) -> "OrderedDict[str, str]":
    """解析对象体内的 `key:"value"` 扁平键值对。

    Args:
        body: 对象体文本（含首尾大括号）。

    Returns:
        key -> value 有序字典（同名 key 取首次出现）。
    """
    out: "OrderedDict[str, str]" = OrderedDict()
    for m in re.finditer(r'([A-Za-z_$][\w$]*)\s*:\s*"((?:[^"\\]|\\.)*)"', body):
        out.setdefault(m.group(1), unescape_js(m.group(2)))
    return out


def build_i18n(bundle: str) -> Tuple[Dict[str, Dict[str, str]], Dict[str, Dict[str, str]]]:
    """构建中/英两套 i18n 词典（namespace -> key -> value）。

    原站语言包在 bundle 中以 `ns:{Key:"值",...}` 形式出现**恰好两次**，
    偏移小的一份是中文，偏移大的一份是英文。

    Args:
        bundle: 解码后的 bundle 全文。

    Returns:
        (zh 词典, en 词典)
    """
    occurrences: Dict[str, List[int]] = {}
    for m in re.finditer(r'(?<![\w$."\'])([A-Za-z][A-Za-z0-9_]{2,40})\s*:\s*\{', bundle):
        occurrences.setdefault(m.group(1), []).append(m.end() - 1)

    zh: Dict[str, Dict[str, str]] = {}
    en: Dict[str, Dict[str, str]] = {}
    for ns, positions in occurrences.items():
        if len(positions) != 2:
            continue
        bodies: List[str] = []
        for pos in positions:
            end: int = match_pair(bundle, pos, "{", "}")
            bodies.append(bundle[pos : end + 1] if end > 0 else "")
        first, second = parse_flat_kv(bodies[0]), parse_flat_kv(bodies[1])
        if not first and not second:
            continue
        zh[ns] = first
        en[ns] = second
    return zh, en


def t(dictionary: Dict[str, Dict[str, str]], ref: str) -> str:
    """按 `ns.Key` 取 i18n 值，取不到时回退为 Key 本身。

    Args:
        dictionary: zh 或 en 词典。
        ref: 形如 `crossLinkingAgents.Type` 的引用。

    Returns:
        对应文案。
    """
    if "." not in ref:
        return ref
    ns, key = ref.split(".", 1)
    return dictionary.get(ns, {}).get(key, key)


# --------------------------------------------------------------------------- #
# 表格解析
# --------------------------------------------------------------------------- #
#: 列定义里 label 的三种写法：
#:   label:i("ns.Key")
#:   label:`${i("ns.Key")}\n  (单位)`
#:   label:"字面量"
LABEL_I18N_RE = re.compile(r'\w+\(\s*"([A-Za-z0-9_]+\.[A-Za-z0-9_]+)"\s*\)')
VALUE_I18N_RE = re.compile(r'^\w+\(\s*"([A-Za-z0-9_]+\.[A-Za-z0-9_]+)"\s*\)$')


class Column:
    """规格表的一列。"""

    def __init__(self, prop: str, label_ref: str, literal_tail: str) -> None:
        """初始化列。

        Args:
            prop: 数据行中的字段名。
            label_ref: i18n 引用（`ns.Key`），无引用时为空串。
            literal_tail: label 模板中 i18n 之外的字面量尾巴（通常是 `(单位)`）。
        """
        self.prop: str = prop
        self.label_ref: str = label_ref
        self.literal_tail: str = literal_tail

    @property
    def unit(self) -> str:
        """从 label 尾巴的括号中解析单位。

        Returns:
            单位字符串；无括号时为空串。
        """
        m = re.search(r"[（(]([^）)]*)[）)]", self.literal_tail)
        return m.group(1).strip() if m else ""

    def label(self, dictionary: Dict[str, Dict[str, str]]) -> str:
        """在指定语言下求值列名（不含单位）。

        Args:
            dictionary: zh 或 en 词典。

        Returns:
            列名文案。
        """
        if self.label_ref:
            return t(dictionary, self.label_ref)
        return self.literal_tail.strip()

    def __repr__(self) -> str:
        """调试用表示。"""
        return f"Column(prop={self.prop!r}, ref={self.label_ref!r}, unit={self.unit!r})"


class Table:
    """一张规格表（列定义 + 数据行）。"""

    def __init__(self, chunk: str, columns: List[Column], rows: List["OrderedDict[str, str]"]) -> None:
        """初始化表。

        Args:
            chunk: 所属 chunk 基名。
            columns: 列定义列表。
            rows: 数据行列表，值为「字面量」或 `ns.Key` 引用（以 `@` 前缀标记）。
        """
        self.chunk: str = chunk
        self.columns: List[Column] = columns
        self.rows: List["OrderedDict[str, str]"] = rows

    @property
    def key_prop(self) -> str:
        """型号所在字段名。

        Returns:
            `hmModel` / `type` / `model` 之一；找不到时返回首列 prop。
        """
        props: List[str] = [c.prop for c in self.columns]
        for candidate in ("hmModel", "type", "model", "productModel"):
            if candidate in props:
                return candidate
        return props[0] if props else ""

    def models(self) -> List[str]:
        """本表全部型号（按原站行序）。

        Returns:
            型号列表。
        """
        kp: str = self.key_prop
        return [str(r.get(kp, "")) for r in self.rows if r.get(kp)]

    def row_of(self, model: str) -> Optional["OrderedDict[str, str]"]:
        """按型号取行。

        Args:
            model: 型号，如 `HM6614`。

        Returns:
            数据行；不存在返回 None。
        """
        kp: str = self.key_prop
        for row in self.rows:
            if str(row.get(kp, "")).strip().upper() == model.strip().upper():
                return row
        return None

    def resolve(self, raw: str, dictionary: Dict[str, Dict[str, str]]) -> str:
        """把行内的原始值在指定语言下求值。

        Args:
            raw: 原始值，`@ns.Key` 表示 i18n 引用。
            dictionary: zh 或 en 词典。

        Returns:
            求值后的文本。
        """
        if raw.startswith("@"):
            return t(dictionary, raw[1:])
        return raw


def _parse_columns(array_text: str) -> List[Column]:
    """解析列定义数组文本。

    Args:
        array_text: 形如 `[{prop:"a",label:i("ns.K")},...]` 的数组文本。

    Returns:
        Column 列表（按原站列序）。
    """
    columns: List[Column] = []
    idx: int = 0
    while True:
        start: int = array_text.find("{", idx)
        if start < 0:
            break
        end: int = match_pair(array_text, start, "{", "}")
        if end < 0:
            break
        obj: str = array_text[start : end + 1]
        idx = end + 1
        m_prop = re.search(r'prop\s*:\s*"([^"]+)"', obj)
        if not m_prop:
            continue
        m_label = re.search(r"label\s*:\s*", obj)
        label_ref: str = ""
        tail: str = ""
        if m_label:
            rest: str = obj[m_label.end() :]
            # 截到该属性结束（下一个 `,align` / `,width` / 对象结尾）
            cut = re.search(r",\s*(?:align|width|minWidth|fixed|sortable)\s*:", rest)
            expr: str = rest[: cut.start()] if cut else rest.rstrip("}")
            m_i18n = LABEL_I18N_RE.search(expr)
            if m_i18n:
                label_ref = m_i18n.group(1)
                tail = (expr[: m_i18n.start()] + expr[m_i18n.end() :])
            else:
                tail = expr
            tail = tail.strip().strip("`\"'")
            tail = tail.replace("${", "").replace("}", "")
            tail = re.sub(r"\s+", " ", tail).strip()
        columns.append(Column(m_prop.group(1), label_ref, tail))
    return columns


def _parse_rows(array_text: str, props: List[str]) -> List["OrderedDict[str, str]"]:
    """解析数据行数组文本。

    Args:
        array_text: 形如 `[{hmModel:"HM15",...},...]` 的数组文本。
        props: 期望字段名集合（用于判定是否为该表数据）。

    Returns:
        数据行列表；i18n 引用以 `@ns.Key` 形式保存。
    """
    rows: List["OrderedDict[str, str]"] = []
    prop_set = set(props)
    idx: int = 0
    while True:
        start: int = array_text.find("{", idx)
        if start < 0:
            break
        end: int = match_pair(array_text, start, "{", "}")
        if end < 0:
            break
        obj: str = array_text[start : end + 1]
        idx = end + 1
        row: "OrderedDict[str, str]" = OrderedDict()
        for m in re.finditer(
            r'([A-Za-z_$][\w$]*)\s*:\s*("(?:[^"\\]|\\.)*"|[A-Za-z_$][\w$]*\(\s*"[^"]+"\s*\))',
            obj,
        ):
            key: str = m.group(1)
            val: str = m.group(2)
            if key not in prop_set:
                continue
            if val.startswith('"'):
                row[key] = unescape_js(val[1:-1])
            else:
                m_ref = VALUE_I18N_RE.match(val)
                row[key] = "@" + m_ref.group(1) if m_ref else val
        if row:
            rows.append(row)
    return rows


def parse_chunk_tables(chunk_base: str, content: str) -> List[Table]:
    """解析某个 chunk 内的全部规格表。

    Args:
        chunk_base: chunk 基名（去 hash）。
        content: 解码后的 chunk 内容。

    Returns:
        Table 列表（按出现顺序）。
    """
    tables: List[Table] = []
    for m in re.finditer(r"\[\s*\{\s*prop\s*:", content):
        start: int = m.start()
        end: int = match_pair(content, start, "[", "]")
        if end < 0:
            continue
        columns: List[Column] = _parse_columns(content[start : end + 1])
        if not columns:
            continue
        props: List[str] = [c.prop for c in columns]
        # 从列定义之后寻找与之字段匹配的数据数组
        rows: List["OrderedDict[str, str]"] = []
        for dm in re.finditer(r"\[\s*\{", content[end:]):
            ds: int = end + dm.start()
            de: int = match_pair(content, ds, "[", "]")
            if de < 0:
                continue
            candidate: List["OrderedDict[str, str]"] = _parse_rows(content[ds : de + 1], props)
            if candidate and len(candidate[0]) >= max(2, len(props) // 2):
                rows = candidate
                break
        tables.append(Table(chunk_base, columns, rows))
    return tables


def load_all_tables(chunk_dir: str = CHUNK_DIR) -> "OrderedDict[str, List[Table]]":
    """扫描 chunk 目录，解析全部规格表。

    Args:
        chunk_dir: chunk 目录。

    Returns:
        chunk 基名 -> Table 列表。
    """
    result: "OrderedDict[str, List[Table]]" = OrderedDict()
    for path in sorted(glob.glob(os.path.join(chunk_dir, "*.js"))):
        base: str = re.sub(r"-[A-Za-z0-9_-]+\.js$", "", os.path.basename(path))
        with open(path, "r", encoding="utf-8", errors="replace") as fh:
            content: str = decode_unicode_escapes(fh.read())
        tables: List[Table] = parse_chunk_tables(base, content)
        if tables:
            result[base] = tables
    return result


def load_chunk_content(chunk_base: str, chunk_dir: str = CHUNK_DIR) -> str:
    """按基名读取并解码单个 chunk。

    Args:
        chunk_base: chunk 基名。
        chunk_dir: chunk 目录。

    Returns:
        解码后的内容；找不到返回空串。
    """
    for path in sorted(glob.glob(os.path.join(chunk_dir, f"{chunk_base}-*.js"))):
        with open(path, "r", encoding="utf-8", errors="replace") as fh:
            return decode_unicode_escapes(fh.read())
    return ""
