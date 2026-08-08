# Known Issues 详情页字段补录 — 交付概览

## TL;DR

3 款产品 7 处详情页字段缺口已补录，三存储一致，QA 独立验收 9/9 PASS。

## 交付状态

- ✅ 工程师 IS_PASS: YES（69/69 检查）
- ✅ QA IS_PASS: YES（9/9 项，路由 NoOne）
- ✅ 产品总数 156 不变，无附带损伤

## 变更明细

| 产品     | id  | 变更                                                                           | 原站来源                     |
| -------- | --- | ------------------------------------------------------------------------------ | ---------------------------- |
| HM901-75 | 31  | chemical_name→双酚A二缩水甘油醚, molecular_formula→(C11H12O3)n, cas→61788-97-4 | hm90175 chunk HmDescriptions |
| 己二胺   | 59  | specs +熔点 42–43°C, +沸点 204–205°C                                           | hexamethylenediamine chunk   |
| 戊二胺   | 60  | specs +熔点 42–43°C, +沸点 178–180°C                                           | pentamethylenediamine chunk  |

## 经核实无需修改

- DMP-30 (id=47): chemical_name/cas/molecular_formula 均已正确（上轮已修）
- MXDA (id=58): 原站本身不展示 CAS，色度/胺值已在 specs 中（上轮已修）

## 文件清单

- `scripts/fieldfill_known_issues.py` — 工程师补录脚本
- `scripts/qa_fieldfill_audit.py` — QA 验收脚本
- `backend/site.db` / `backend/products_full.json` / `backend/products_seed.json` — 三存储已更新
- `backend/*.bak-fieldfill-*` — 备份文件

## 已知遗留（非阻塞）

- `frontend/dist-verify-104132/` 临时构建验证目录待用户手动删除（`rm -rf frontend/dist-verify-104132`）
