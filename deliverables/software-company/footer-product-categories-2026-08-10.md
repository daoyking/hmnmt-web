# 页脚「产品中心」分类补全 —— 操作说明与对账记录

日期：2026-08-10 ｜ 执行：寇豆码 ｜ 关联任务：首页视觉优化 4 项之「任务 4」

## 1. 原站权威核对结论

权威源：`site/rendered_dom.html` 的 `.footer-container` → `.footer-column` →
`<h3 class="footer-title">`，配合 `site/assets/index-BoXrfYAS.js` 的 i18n 词典交叉验证。

原站页脚共 **4 列**（不是派单描述的 5 列）：

| #   | 列标题                 | 条目数 | 条目                                                                               |
| --- | ---------------------- | ------ | ---------------------------------------------------------------------------------- |
| 1   | （无标题，公司信息列） | —      | logo + 公司简介 + 4 个社交按钮                                                     |
| 2   | 快速链接               | 6      | 首页 / 关于我们 / 企业发展 / 产品中心 / 申请样品 / 联系我们                        |
| 3   | **产品分类**           | **7**  | 功能性树脂 / 催化剂与助剂 / 胺类产品 / 环氧稀释剂 / 固化剂 / 化工中间体 / 化工试剂 |
| 4   | 关注我们               | 3      | 隐私政策 / 服务条款 / 网站地图                                                     |

派单里写的「环氧稀释剂 / 胺类固化剂 / 胺类扩链剂 / 其它产品」在原站页脚**不存在**，
以原站渲染为准已修正。7 个分类与原站 i18n `productCenter.*` 的 7 个键一一对应：

```
functionalResin 功能性树脂        catalystsAndAdditives 催化剂与助剂
aminoAcids 胺类产品               epoxyDiluents 环氧稀释剂
crossLinkingAgents 固化剂         chemicalIntermediates 化工中间体
chemicalReagents 化工试剂
```

英文名逐字取自同一 bundle 的 en-US 词典：Functional Resin / Catalysts and Additives /
Amine Products / Epoxy Diluents / Curing Agent / Chemical Intermediates / Chemical Reagents。

## 2. 数据来源

- 接口：`GET /api/footer_links`，由 `backend/server.js:197` 的 `LIST` 映射通用生成，
  直读 SQLite 表 `footer_links`（`backend/db.js:56` 建表，`:273` 首次启动种子）。
- 后台可视化编辑：`admin/src/views/FooterManage.vue`（分组 / 标题 / 链接 / 排序，增删改齐全），
  所以本次补种后管理员仍可自行调整，无需改代码。

## 3. 补种前后差异

补种前「产品中心」分组只有 3 条，且链接指向 `/products?cat=xxx`——该 query 参数
在 `frontend/src/router/index.js` 里没有任何消费方，点击只会落到产品总览页，属失效链接。

| 分类         | 补种前                                | 补种后                                                                                                   |
| ------------ | ------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| 功能性树脂   | 有，链接 `/products?cat=功能性树脂`   | 链接改 `/products/functionalResin`，EN 由 `Functional Resins` 校正为 `Functional Resin`                  |
| 催化剂与助剂 | 有，链接 `/products?cat=催化剂与助剂` | 链接改 `/products/catalystsAndAdditives`，EN 由 `Catalysts & Additives` 校正为 `Catalysts and Additives` |
| 胺类产品     | 有，链接 `/products?cat=胺类产品`     | 链接改 `/products/aminoAcids`                                                                            |
| 环氧稀释剂   | **缺失**                              | 新增 → `/products/epoxyDiluents`                                                                         |
| 固化剂       | **缺失**                              | 新增 → `/products/crossLinkingAgents`                                                                    |
| 化工中间体   | **缺失**                              | 新增 → `/products/chemicalIntermediates`                                                                 |
| 化工试剂     | **缺失**                              | 新增 → `/products/chemicalReagents`                                                                      |

slug 取自 `frontend/src/data/productTreeData.js` 的 `categoryKey`，与原站 `/product/:slug`
同名，且能被 `router` 的 `/products/:slug` 正确消费。

## 4. 化工中间体 / 化工试剂的展示策略

这两个分类在源数据中 **0 条产品**，且 `frontend/src/store/site.js:51` 记录了用户此前的
确认结论：「化工中间体 / 化工试剂在源数据中无产品，直接隐藏不展示」。

沿用项目既有约定（`visibleProducts()` 注释：**DB 数据保持忠实不变，展示层统一过滤**）：

- **数据层**：`footer_links` 表按原站忠实存 7 条，对账脚本可 100% 对齐原站；
- **展示层**：`frontend/src/components/SiteFooter.vue` 复用同一个 `HIDDEN_CATEGORIES`
  常量过滤，页脚实际渲染 5 条，不会出现点进去空空如也的死链。

若后续这两个分类补上了产品，只需从 `HIDDEN_CATEGORIES` 移除，页脚与产品列表会同时放出，
无需再动数据库。

## 5. 复现操作

```bash
# 1) 备份（脚本本身幂等，但改库前建议留底）
cp backend/site.db "backend/site.db.bak-$(date +%Y%m%d-%H%M%S)"

# 2) 预演，只打印不写库
node backend/scripts/seed_footer_links.cjs --dry-run

# 3) 正式补种（可重复执行，已存在的条目只校正 link/title_en/sort，不改中文标题）
node backend/scripts/seed_footer_links.cjs

# 4) 对账：原站 rendered_dom.html ⇄ /api/footer_links（服务未起时自动回落读 site.db）
node scripts/verify_footer_links.cjs
```

全新环境无需执行脚本：`backend/db.js` 的首次启动种子已同步为 7 条。

## 6. 本次对账结果

```
原站（site/rendered_dom.html 「产品分类」列）共 7 条
新站（footer_links 分组「产品中心」）共 7 条
缺失: 无     多余: 无     顺序: 与原站一致
FOOTER_PRODUCTS: PASS
```

## 7. 遗留问题（需主理人裁决，本次未动）

1. **分组标题不一致**：原站列标题是「产品分类 / Product Categories」，新站是
   「产品中心 / Product Center」（`frontend/src/i18n/index.js:284` 的 `groupMap`）。
2. **整体分组结构不一致**：原站是 快速链接 / 产品分类 / 关注我们，新站是
   关于我们 / 产品中心 / 联系我们，且新站缺「关注我们」列（隐私政策 / 服务条款 / 网站地图）。
3. **社交按钮数量**：原站 4 个（微信 / 微博 / LinkedIn / 全球站），新站 2 个（微信 / 微博）。

以上 3 条均超出「补全产品中心列表」的派单范围，且互相牵连（改一个会造成局部不一致），
建议作为独立的「页脚 1:1 对齐」任务统一处理。
