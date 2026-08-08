#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""产品规格真值化回归测试.

断言四处存储中的产品规格数据已全部真值化：
  - 产品数 == 120
  - 规格总条数 == 674
  - source == "original" 的条数 == 674
  - source == "best-effort" 的条数 == 0
  - pending_verification == True 的条数 == 0

覆盖存储：
  1. backend/products_full.json
  2. backend/products_seed.json
  3. backend/site.db -> products.specs_json
  4. GET http://localhost:3001/api/site/full

用法::

    python3 scripts/verify_specs_regression.py

退出码 0 表示全部通过，1 表示存在失败用例。
"""

from __future__ import annotations

import json
import os
import sqlite3
import sys
import urllib.error
import urllib.request
from dataclasses import dataclass, field

# ---------------------------------------------------------------------------
# 常量配置
# ---------------------------------------------------------------------------

EXPECTED_PRODUCTS = 120
EXPECTED_SPECS = 674
ORIGINAL_SOURCE = "original"
BEST_EFFORT_SOURCE = "best-effort"

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.dirname(SCRIPT_DIR)
BACKEND_DIR = os.path.join(PROJECT_ROOT, "backend")

PRODUCTS_FULL = os.path.join(BACKEND_DIR, "products_full.json")
PRODUCTS_SEED = os.path.join(BACKEND_DIR, "products_seed.json")
SITE_DB = os.path.join(BACKEND_DIR, "site.db")
API_URL = "http://127.0.0.1:3001/api/site/full"
API_FALLBACK_URLS = (
    "http://localhost:3001/api/site/full",
    "http://[::1]:3001/api/site/full",
)
API_TIMEOUT = 10

# 本机回环请求必须绕开环境里的 HTTP_PROXY，否则会被代理拦截成 502/拒绝连接
LOCAL_OPENER = urllib.request.build_opener(urllib.request.ProxyHandler({}))

GREEN, RED, YELLOW, BOLD, RESET = (
    "\033[32m",
    "\033[31m",
    "\033[33m",
    "\033[1m",
    "\033[0m",
)


# ---------------------------------------------------------------------------
# 统计与结果模型
# ---------------------------------------------------------------------------


@dataclass
class SpecStats:
    """一处存储的规格统计结果。"""

    products: int = 0
    total: int = 0
    original: int = 0
    best_effort: int = 0
    other_source: int = 0
    pending: int = 0
    offenders: list[str] = field(default_factory=list)

    def absorb(self, product_name: str, specs: list) -> None:
        """累加单个产品的规格统计。"""
        self.products += 1
        for idx, spec in enumerate(specs or []):
            self.total += 1
            source = spec.get("source")
            pending = spec.get("pending_verification")
            if source == ORIGINAL_SOURCE:
                self.original += 1
            elif source == BEST_EFFORT_SOURCE:
                self.best_effort += 1
                self._record(product_name, idx, spec, "source=best-effort")
            else:
                self.other_source += 1
                self._record(product_name, idx, spec, f"source={source!r}")
            if pending is not False:
                self.pending += 1
                self._record(
                    product_name, idx, spec, f"pending_verification={pending!r}"
                )

    def _record(self, product_name: str, idx: int, spec: dict, reason: str) -> None:
        if len(self.offenders) < 20:
            label = spec.get("label", "?")
            self.offenders.append(f"{product_name}[{idx}] {label}: {reason}")


@dataclass
class CaseResult:
    """单条断言的结果。"""

    name: str
    passed: bool
    detail: str = ""


class TestReport:
    """收集并渲染所有断言结果。"""

    def __init__(self) -> None:
        self.cases: list[CaseResult] = []

    def check(self, name: str, actual, expected, extra: str = "") -> bool:
        passed = actual == expected
        detail = f"expected={expected}, actual={actual}"
        if extra:
            detail = f"{detail} | {extra}"
        self.cases.append(CaseResult(name, passed, detail))
        return passed

    def fail(self, name: str, detail: str) -> None:
        self.cases.append(CaseResult(name, False, detail))

    def add(self, name: str, passed: bool, detail: str = "") -> None:
        self.cases.append(CaseResult(name, passed, detail))

    @property
    def passed(self) -> int:
        return sum(1 for c in self.cases if c.passed)

    @property
    def failed(self) -> int:
        return sum(1 for c in self.cases if not c.passed)

    def render(self) -> bool:
        print(f"\n{BOLD}{'=' * 72}{RESET}")
        print(f"{BOLD}产品规格真值化 · 回归测试报告{RESET}")
        print(f"{BOLD}{'=' * 72}{RESET}")
        group = None
        for case in self.cases:
            current = case.name.split(" :: ")[0]
            if current != group:
                group = current
                print(f"\n{BOLD}[{group}]{RESET}")
            tag = f"{GREEN}PASS{RESET}" if case.passed else f"{RED}FAIL{RESET}"
            label = case.name.split(" :: ")[-1]
            print(f"  {tag}  {label:<34} {case.detail}")

        total = len(self.cases)
        rate = (self.passed / total * 100) if total else 0.0
        print(f"\n{BOLD}{'-' * 72}{RESET}")
        print(
            f"{BOLD}总计: {total}  通过: {GREEN}{self.passed}{RESET}{BOLD}  "
            f"失败: {RED if self.failed else GREEN}{self.failed}{RESET}{BOLD}  "
            f"通过率: {rate:.1f}%{RESET}"
        )
        ok = self.failed == 0
        verdict = (
            f"{GREEN}{BOLD}RESULT: ALL PASS — 674 条规格零 best-effort 残留{RESET}"
            if ok
            else f"{RED}{BOLD}RESULT: FAILED — 存在未通过断言{RESET}"
        )
        print(verdict)
        print(f"{BOLD}{'=' * 72}{RESET}\n")
        return ok


# ---------------------------------------------------------------------------
# 数据加载
# ---------------------------------------------------------------------------


def load_json_file(path: str) -> list[dict]:
    """读取产品 JSON 文件，返回产品对象列表。"""
    with open(path, "r", encoding="utf-8") as fh:
        data = json.load(fh)
    if isinstance(data, dict):
        data = data.get("products", [])
    if not isinstance(data, list):
        raise ValueError(f"{path} 顶层结构应为 list 或含 products 的 dict")
    return data


def parse_specs(raw) -> list:
    """兼容 list / JSON 字符串两种 specs 表达。"""
    if raw is None or raw == "":
        return []
    if isinstance(raw, list):
        return raw
    if isinstance(raw, (str, bytes)):
        parsed = json.loads(raw)
        return parsed if isinstance(parsed, list) else []
    return []


def stats_from_products(products: list[dict], specs_key: str) -> SpecStats:
    stats = SpecStats()
    for product in products:
        name = product.get("name") or product.get("name_en") or "<unnamed>"
        stats.absorb(name, parse_specs(product.get(specs_key)))
    return stats


# ---------------------------------------------------------------------------
# 各存储检查
# ---------------------------------------------------------------------------


def assert_stats(report: TestReport, group: str, stats: SpecStats) -> None:
    """对一处存储的统计结果套用统一断言集。"""
    report.check(f"{group} :: 产品数", stats.products, EXPECTED_PRODUCTS)
    report.check(f"{group} :: 规格总数 total", stats.total, EXPECTED_SPECS)
    report.check(f"{group} :: source=original", stats.original, EXPECTED_SPECS)
    report.check(f"{group} :: source=best-effort", stats.best_effort, 0)
    report.check(f"{group} :: source 其它异常值", stats.other_source, 0)
    report.check(f"{group} :: pending_verification=true", stats.pending, 0)
    if stats.offenders:
        print(f"{YELLOW}  ! {group} 异常样本(最多20条):{RESET}")
        for line in stats.offenders:
            print(f"{YELLOW}    - {line}{RESET}")


def check_json_file(report: TestReport, group: str, path: str) -> None:
    if not os.path.exists(path):
        report.fail(f"{group} :: 文件存在", f"缺失: {path}")
        return
    report.add(f"{group} :: 文件存在", True, path)
    try:
        products = load_json_file(path)
    except (OSError, ValueError, json.JSONDecodeError) as exc:
        report.fail(f"{group} :: JSON 可解析", f"{type(exc).__name__}: {exc}")
        return
    report.add(f"{group} :: JSON 可解析", True, f"{len(products)} 个产品对象")
    assert_stats(report, group, stats_from_products(products, "specs"))


def check_sqlite(report: TestReport, group: str, db_path: str) -> None:
    if not os.path.exists(db_path):
        report.fail(f"{group} :: 数据库存在", f"缺失: {db_path}")
        return
    report.add(f"{group} :: 数据库存在", True, db_path)
    conn = None
    try:
        conn = sqlite3.connect(f"file:{db_path}?mode=ro", uri=True)
        conn.row_factory = sqlite3.Row
        rows = conn.execute("SELECT name, specs_json FROM products").fetchall()
    except sqlite3.Error as exc:
        report.fail(f"{group} :: 查询 products 表", f"sqlite3.Error: {exc}")
        return
    finally:
        if conn is not None:
            conn.close()

    report.add(f"{group} :: 查询 products 表", True, f"{len(rows)} 行")
    stats = SpecStats()
    for row in rows:
        name = row["name"] or "<unnamed>"
        try:
            specs = parse_specs(row["specs_json"])
        except json.JSONDecodeError as exc:
            report.fail(f"{group} :: specs_json 可解析", f"{name}: {exc}")
            return
        stats.absorb(name, specs)
    report.add(f"{group} :: specs_json 可解析", True, "全部行解析成功")
    assert_stats(report, group, stats)


def fetch_json(url: str) -> tuple[int, dict]:
    """绕过本机代理请求接口，返回 (状态码, 解析后的 JSON)。"""
    req = urllib.request.Request(url, headers={"Accept": "application/json"})
    with LOCAL_OPENER.open(req, timeout=API_TIMEOUT) as resp:
        return resp.status, json.loads(resp.read().decode("utf-8"))


def check_api(report: TestReport, group: str, url: str) -> None:
    candidates = (url, *API_FALLBACK_URLS)
    status, payload, used, errors = None, None, None, []
    for candidate in candidates:
        try:
            status, payload = fetch_json(candidate)
            used = candidate
            break
        except (urllib.error.URLError, OSError) as exc:
            errors.append(f"{candidate}: {type(exc).__name__} {exc}")
        except json.JSONDecodeError as exc:
            report.fail(f"{group} :: 响应为合法 JSON", f"{candidate}: {exc}")
            return

    if payload is None:
        report.fail(
            f"{group} :: 接口可访问",
            "全部候选地址均失败 -> " + " | ".join(errors),
        )
        return
    report.add(f"{group} :: 接口可访问", True, used)

    report.check(f"{group} :: HTTP 状态码", status, 200, used)
    products = payload.get("products")
    if not isinstance(products, list):
        report.fail(f"{group} :: 响应含 products 数组", f"实际类型 {type(products)}")
        return
    report.add(f"{group} :: 响应含 products 数组", True, f"{len(products)} 项")

    key = "specs_json" if products and "specs_json" in products[0] else "specs"
    stats = SpecStats()
    for product in products:
        name = product.get("name") or "<unnamed>"
        try:
            specs = parse_specs(product.get(key))
        except json.JSONDecodeError as exc:
            report.fail(f"{group} :: {key} 可解析", f"{name}: {exc}")
            return
        stats.absorb(name, specs)
    report.add(f"{group} :: {key} 可解析", True, f"字段={key}")
    assert_stats(report, group, stats)


# ---------------------------------------------------------------------------
# 入口
# ---------------------------------------------------------------------------


def main() -> int:
    report = TestReport()
    print(f"{BOLD}>> 正在校验 4 处存储的规格真值化状态...{RESET}")
    check_json_file(report, "1. products_full.json", PRODUCTS_FULL)
    check_json_file(report, "2. products_seed.json", PRODUCTS_SEED)
    check_sqlite(report, "3. site.db(products)", SITE_DB)
    check_api(report, "4. API /api/site/full", API_URL)
    return 0 if report.render() else 1


if __name__ == "__main__":
    sys.exit(main())
