# USER.md — 用户画像

> 本文件描述本工作区用户的身份、技术背景与工作偏好，供助手在协作时参照。
> 数据来源：跨项目长期记忆 + 本工作区项目上下文。如有出入，以用户当面对齐为准。

## 基本信息

- **姓名**：金道洋（jindy）
- **角色**：前端工程师

## 技术栈

- **框架**：React / Vue / Svelte / SolidJS
- **语言**：TypeScript / JavaScript
- **构建**：Vite
- **运行时**：Node.js
- **关注方向**：AI 与前端工程化

## 工作偏好

- **执行模式**：偏好直接执行（Craft 模式），不需要过多确认；能用工具直接办就直接办
- **沟通语言**：中文
- **风格**：务实、追求 1:1 精确还原，反对臆造与「顺手美化」
- **质量意识**：重视代码审查、零漂移校验与可复现的自动化脚本

## 知识库

- **Obsidian Vault**：`/Users/jindy/Library/Mobile Documents/com~apple~CloudDocs/Obsidian/my-obsidian`（2026-08-12 迁入 iCloud Drive，Mac/iPhone 同步）
- **方法**：卡帕西 LLM Wiki 方法（三层 raw / wiki / schema + Ingest / Query / File Back / Lint）
- **已装插件**：Dataview / Excalidraw / QuickAdd / Smart Connections / Templater / Linter

## 环境与技巧

- git push 偶发 `HTTP2 framing layer` / `empty reply` → 用
  `git -c http.version=HTTP/1.1 -c http.postBuffer=524288000 push origin main` 稳定解决
- PDF 解析：`/Users/jindy/.workbuddy/binaries/python/envs/default` 下的 pypdf 提取全文 + 大纲
- Chrome 书签可读：`~/Library/Application Support/Google/Chrome/Default/Bookmarks`（JSON）
- 可复用 Skill：`~/.workbuddy/skills/obsidian-llm-wiki/`

## 当前项目（本工作区）

- **项目**：湖北鸿萌新材料公司网站（hmnmt.com）逐字 1:1 复刻
- **技术栈**：前端 Vue3 + Vite + Element Plus + Tailwind；后端 Express5 + Node22；单端口 3001
- **核心原则**：「复印机，不是编辑」——页面内容 + 布局与原站逐字一致，不允许美化、不允许臆造（如 3D 分子式）
- **质量门禁**：Husky（pre-commit → lint-staged + ESLint `--max-warnings 0` + Prettier；commit-msg → commitlint Conventional Commits）
- **代码审查**：C1 普通 / C2 公共·接口 / C3 安全·数据·架构 / C4 热修 四级；Blocker 禁合并
