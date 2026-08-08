import js from '@eslint/js';
import vue from 'eslint-plugin-vue';
import prettierConfig from 'eslint-config-prettier';
import globals from 'globals';

export default [
  {
    // 忽略构建产物、依赖、数据/备份文件
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/build/**',
      'site/**',
      '**/*.map',
      '**/*.config.js',
      '**/*.config.mjs',
      '**/*.cjs',
      // Vite 启动时生成的临时配置快照，非源码
      '**/*.timestamp-*.mjs',
      'backend/site.db*',
      'backend/*.bak*'
    ]
  },

  // 基础 JS 推荐规则（覆盖所有 .js）
  js.configs.recommended,

  // Vue 推荐规则（自动用 vue-eslint-parser 处理 .vue）
  ...vue.configs['flat/recommended'],

  // .vue 文件：浏览器环境
  {
    files: ['**/*.vue'],
    languageOptions: {
      parserOptions: { parser: 'espree', ecmaVersion: 2022, sourceType: 'module' },
      globals: { ...globals.browser }
    }
  },

  // 前端/后台源码：ESM + 浏览器/Node 全局
  {
    files: ['frontend/src/**/*.js', 'admin/src/**/*.js'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: { ...globals.browser, ...globals.node }
    }
  },

  // 后端源码：CommonJS + Node 全局
  {
    files: ['backend/**/*.js'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'commonjs',
      globals: { ...globals.node }
    }
  },

  // ── 团队通用规范（阶段 B：存量已清零，关键项一律 error，违反即挡住合并） ──
  //
  // 分级依据：
  //   error = 会引发缺陷、安全风险或明确的坏味道，必须改；
  //   warn  = 风格偏好，不阻断（当前 CI 以 --max-warnings 0 运行，
  //           故新增 warn 同样需处理，只是语义上区分「必须」与「建议」）。
  {
    rules: {
      // —— 正确性 ——
      // 未使用变量：不检查 catch 参数（ESLint 9 新默认会报 `catch (e) {}`，
      // 本项目大量用于幂等迁移/存储降级，属预期写法）；`_` 前缀视为有意忽略。
      'no-unused-vars': [
        'error',
        {
          caughtErrors: 'none',
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_'
        }
      ],
      'no-undef': 'error',
      'no-debugger': 'error',
      // 允许空的 catch 块：用于幂等 schema 迁移 / localStorage 写入，
      // 吞掉「列已存在 / 存储不可用」属预期行为；非空 catch、空 if/for 仍报错。
      'no-empty': ['error', { allowEmptyCatch: true }],
      // 强制严格相等，但放行 `x == null` —— 同时判 null/undefined 的标准惯用法。
      eqeqeq: ['error', 'always', { null: 'ignore' }],
      'prefer-const': 'error',
      'no-var': 'error',

      // —— 安全（对应《代码审查标准与流程》安全维度，均为 Blocker 级）——
      'no-eval': 'error',
      'no-implied-eval': 'error',
      'no-new-func': 'error',
      'no-script-url': 'error',

      // —— Vue ——
      'vue/multi-word-component-names': 'off',
      'vue/max-attributes-per-line': 'off',
      // v-html 有 XSS 风险：确属可信来源时须就地 eslint-disable 并写明理由。
      'vue/no-v-html': 'error',
      'vue/require-default-prop': 'error',
      'vue/no-template-shadow': 'error'
    }
  },

  // ── 前端 / 后台：浏览器侧禁止调试输出，仅放行 warn / error ──────────
  {
    files: ['frontend/**/*.{js,vue}', 'admin/**/*.{js,vue}'],
    rules: {
      'no-console': ['error', { allow: ['warn', 'error'] }]
    }
  },

  // ── 后端服务：Node 进程以 stdout/stderr 为日志通道，console 是正当输出 ──
  {
    files: ['backend/**/*.js'],
    rules: {
      'no-console': 'off'
    }
  },

  // ── Node 端一次性脚本 / 测试：ESM + Node 全局 ────────────────────────
  // 这批文件既不属 frontend/src 也不属后端服务源码，此前未被任何 languageOptions
  // 覆盖，导致 `process` / `Buffer` 误报 no-undef。它们跑在 Node 进程里，
  // Node 全局是正当可用的，属配置覆盖缺口而非代码缺陷。
  {
    files: [
      'scripts/**/*.{js,mjs}',
      'frontend/scripts/**/*.{js,mjs}',
      'backend/tests/**/*.{js,mjs}',
      'backend/scripts/**/*.mjs'
    ],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: { ...globals.node }
    }
  },

  // backend/scripts 下「以 .js 命名但实为 ESM」的少数例外。
  // 该目录 26 个脚本中 24 个是 CommonJS，已由上方 `backend/**/*.js` 块正确按
  // commonjs 解析；此处只把这 2 个 ESM 例外单独切回 module。
  // 注意：不可对 `backend/scripts/**` 整目录切 module —— 那会让 24 个 CJS 脚本
  // 集体报 require / module is not defined，把问题放大而非解决。
  {
    files: ['backend/scripts/final_1to1_check.js', 'backend/scripts/verify_frontend_tree.js'],
    languageOptions: { sourceType: 'module' }
  },

  // ── 必须放在最后 ──────────────────────────────────────────────────
  // 关闭所有与 Prettier 冲突的「排版类」规则（缩进、换行、引号、属性折行…）。
  // 分工：排版一律交给 Prettier，ESLint 只管代码正确性与坏味道。
  // 缺了这一层，lint 与 format 双硬门禁会互相改写、陷入死循环。
  prettierConfig
];
