# 代码审查工具链 · 配置与验证说明

配套《代码审查标准与流程.md》。本目录说明工具链如何落地、如何本地验证。

## 目录结构（均在仓库根）

```
package.json            # 工具链依赖与脚本（lint/format/husky/commitlint）
eslint.config.js        # ESLint 9 flat config，覆盖 frontend/admin/backend
.prettierrc.json        # Prettier 格式化规则
.editorconfig           # 跨编辑器基础格式
commitlint.config.cjs   # Conventional Commits 提交规范
.husky/pre-commit       # 提交前 lint-staged（只修本次改动文件）
.husky/commit-msg       # 提交信息校验
.github/workflows/ci.yml# PR 门禁：lint → test → build
```

## 本地安装

> 工具链依赖装在仓库根 `node_modules`，与应用包（frontend/admin/backend）各自的依赖互不干扰。

```bash
npm install            # 安装根工具链 + 初始化 husky 钩子（prepare 脚本）
```

## 常用命令（仓库根执行）

```bash
npm run lint           # ESLint 扫描全部源码（--max-warnings 99999，报错才红）
npm run lint:fix       # 自动修复可修复项
npm run format         # Prettier 格式化全部受管文件
npm run format:check   # CI 用：检查格式一致性
```

## 验证清单（落地后请逐项确认）

1. **Husky 钩子已激活**
   ```bash
   git config core.hooksPath        # 应指向 .husky
   ls -l .husky/pre-commit .husky/commit-msg
   ```
2. **提交信息被拦截（故意写一个非法信息应失败）**
   ```bash
   git commit --allow-empty -m "乱写的信息"   # 预期：commitlint 报错并拒绝
   git commit --allow-empty -m "fix: 修正上传校验逻辑"  # 预期：通过
   ```
3. **lint-staged 只作用本次改动**
   修改一个 .vue 或 .js 文件后 `git add` 并 `git commit`，应看到 ESLint 自动 fix + Prettier 格式化。
4. **ESLint 能正常加载配置**
   ```bash
   npx eslint frontend/src/App.vue admin/src/App.vue backend/server.js
   ```
5. **CI 在 PR 上触发**（推送分支 / 开 PR 后到 Actions 查看 quality-gate 作业）。

## 阶段说明（与标准文档第 9 节一致）

- **阶段 A（当前）**：CI 的 lint / format 为 `continue-on-error`（report-only），保证新增代码经 Husky 强制过 lint+format，但存量历史问题不阻塞合并。
- **阶段 B（清理一轮后）**：将 `ci.yml` 中两处 `continue-on-error: true` 移除，并把 `eslint.config.js` 关键规则（no-undef / no-unused-vars / 安全类）由 `warn` 升为 `error`，CI 即变硬性门禁。

## 升级依赖 / 加规则

- 加 ESLint 规则：改 `eslint.config.js` 末段 `rules`。
- 加依赖审计：CI 已装工具链，可在 `quality-gate` 增加 `npm audit --audit-level high`。
- 任何工具配置变更需经 Maintainer + 资深批准，并同步更新《代码审查标准与流程.md》。
