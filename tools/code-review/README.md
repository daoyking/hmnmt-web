# 代码审查工具链 · 配置与验证说明

配套《代码审查标准与流程.md》。本目录说明工具链如何落地、如何本地验证。

## 目录结构（均在仓库根）

```
package.json            # 工具链依赖与脚本（lint/format/husky/commitlint/lint-staged）
eslint.config.js        # ESLint 9 flat config，覆盖 frontend/admin/backend
.prettierrc.json        # Prettier 格式化规则
.prettierignore         # 数据文件/产物不参与格式化
.editorconfig           # 跨编辑器基础格式
commitlint.config.cjs   # Conventional Commits 提交规范
.husky/pre-commit       # 提交前 lint-staged（只处理本次改动文件）
.husky/commit-msg       # 提交信息校验
.github/workflows/ci.yml# PR 门禁：quality-gate / commit-lint / test-and-build
frontend/src/utils/sanitize.js  # v-html 白名单净化工具（安全基础设施）
```

### 关键设计：为什么必须有 `eslint-config-prettier`

ESLint（含 `eslint-plugin-vue`）自带一批排版规则（缩进、换行、属性折行…），
与 Prettier 的排版结论会冲突。若 lint 与 format 同时为硬门禁，两者会互相改写、
陷入「A 改完 B 报错」的死循环。

因此 `eslint.config.js` **最后一项**必须是 `prettierConfig`，用于关闭所有排版类规则。
职责边界：**排版归 Prettier，代码正确性归 ESLint**。改配置时不要挪动它的位置。

## 本地安装

> 工具链依赖装在仓库根 `node_modules`，与应用包（frontend/admin/backend）各自的依赖互不干扰。

```bash
npm install            # 安装根工具链 + 初始化 husky 钩子（prepare 脚本）
```

## 常用命令（仓库根执行）

```bash
npm run lint           # ESLint 扫描全部源码（--max-warnings 0，任何问题即红）
npm run lint:fix       # 自动修复可修复项
npm run format         # Prettier 格式化全部受管文件
npm run format:check   # CI 用：检查格式一致性
```

> 提交被 pre-commit 挡住时，先跑 `npm run lint:fix && npm run format`，
> 多数问题会自动消失；剩下的是真正需要人改的。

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

- **阶段 A —— 已完成**：建立工具链、清理存量告警。
  存量问题由 83 项降至 **0**，其中 60 项经甄别属规则误配（运维脚本的 console、
  `x == null` 惯用法、ESLint 9 新增的 catch 参数检查），已按代码性质分区豁免；
  其余 23 项为真实缺陷，逐个修复。
- **阶段 B —— 已生效（当前）**：
  - `eslint.config.js` 关键规则升为 `error`（未使用变量 / 未定义变量 / `eqeqeq` /
    `no-var` / `prefer-const` / 前端 `console.log` / `v-html` / 安全四项）；
  - `npm run lint` 采用 `--max-warnings 0`；
  - `ci.yml` 移除全部 `continue-on-error`，lint、format、commitlint 均为**硬门禁**。

### 门禁实测记录

| 场景                                                 | 预期 | 实测                                      |
| ---------------------------------------------------- | ---- | ----------------------------------------- |
| 提交信息 `随便写点啥`                                | 拒绝 | ✅ commit-msg 拦截，未产生提交            |
| 提交信息 `chore: ...`                                | 通过 | ✅ 基线提交成功                           |
| 提交含 `console.log` / 未使用变量 / `==` 的文件      | 拒绝 | ✅ pre-commit 报 3 error 并自动回滚暂存区 |
| `npm run lint` / `format:check` / `backend npm test` | 全绿 | ✅ exit 0                                 |
| `frontend` / `admin` 构建                            | 成功 | ✅ 均构建通过                             |

## 升级依赖 / 加规则

- 加 ESLint 规则：改 `eslint.config.js` 末段 `rules`。
- 加依赖审计：CI 已装工具链，可在 `quality-gate` 增加 `npm audit --audit-level high`。
- 任何工具配置变更需经 Maintainer + 资深批准，并同步更新《代码审查标准与流程.md》。
