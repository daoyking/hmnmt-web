module.exports = {
  extends: ['@commitlint/config-conventional'],
  rules: {
    // 类型允许集（与 PR 模板/CHANGELOG 对齐）
    'type-enum': [
      2,
      'always',
      ['feat', 'fix', 'docs', 'style', 'refactor', 'perf', 'test', 'build', 'ci', 'chore', 'revert']
    ],
    'subject-max-length': [2, 'always', 100],
    'header-max-length': [2, 'always', 120]
  }
};
