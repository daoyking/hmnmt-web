# 后台管理系统 · 工业科技风 UI 重构概览

> 日期：2026-07-31 ｜ 范围：仅后台（admin/）｜ 风格：工业科技风

## 设计目标

为湖北鸿萌新材料后台管理系统建立一套「工业科技风」界面：以科技蓝 `#1e6fff` 为主色、青色 `#06b6d4` 为强调，深色侧栏 + 浅色内容的经典后台格局，明暗双主题自适应，整体专业、可信、易用，符合后台用户习惯（左导航 + 顶栏 + 卡片 + 表格 + 弹窗）。

## 设计令牌（admin/src/styles/admin.css）

- 主色 `--hm-brand:#1e6fff`，渐变 `--hm-brand-grad`（蓝→青），强调 `--hm-cyan:#06b6d4`
- 语义色：成功 `#10b981` / 警告 `#f59e0b` / 危险 `#ef4444`
- 浅色：页面底 `#eef2f8`、卡片 `#fff`、文字 `#0f1b2d`
- 深色（`[data-theme="dark"]`）：页面底 `#0a0f1c`、卡片 `#121b2e`、文字 `#e8eef8`
- 侧栏始终深色渐变 `#0c1424→#122036`
- 圆角 `--hm-radius:12px`，阴影/大阴影双档，自定义滚动条

## 实施改动

1. **新增 `admin/src/styles/admin.css`**：设计令牌 + Element Plus 语义令牌覆盖（主色、文字、边框、圆角、字体）+ 全局组件美化（卡片/表格/按钮/输入框/弹窗/滚动条）+ `.page-head` 工具类。main.js 置于 EP 样式之后引入。
2. **重写 `layout/AdminLayout.vue`**：深色渐变侧栏（六边形分子几何 logo + 分组导航 + 青色激活指示条/辉光）；顶栏含面包屑、明暗分段切换（☀️/🌙/🖥️）、用户下拉（头像+修改密码+退出）。
3. **重写 `views/Login.vue`**：全屏工业背景（渐变+网格+辉光光斑）、玻璃质感卡片、品牌标记。
4. **重写 `views/Dashboard.vue`**：工业风 KPI 卡片（图标+大数字+标签）、站点信息面板、产品分类分布 CSS 条形图（聚合 /site/full）。
5. **新增 `components/PageHead.vue`** + **重写 `views/ProductManage.vue`**：复用页面头与美化表格/规格编辑器。
6. 其余 ~9 个 CRUD 页（站点设置/联系我们/Banner/新闻/企业发展/愿景使命/公司简介/页脚/子页面）经全局令牌自动焕新，无需逐个改写。

## 验证

- `npm run build` 通过；产物 `dist/assets/index-*.css` 含 `--hm-brand`、`--hm-cyan`、明暗双块、`--el-color-primary: var(--hm-brand)` 覆盖（浅色 + 暗色块均生效）。
- 后端（pid 46735）3001 端口 `/admin/` 返回 200，已加载新构建。

## 访问

- 后台：`http://localhost:3001/admin/`（默认 admin / admin123456）
