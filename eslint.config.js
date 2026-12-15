// Only the rules that catch real breakage: a name that does not exist, one declared twice or imported twice, one left over, a
// declaration in a bare case, a case that falls through, code that can never run.
import globals from 'globals';

const rules = { 'no-undef': 'error', 'no-redeclare': 'error', 'no-dupe-keys': 'error', 'no-duplicate-imports': 'error', 'no-case-declarations': 'error', 'no-fallthrough': 'error', 'no-self-assign': 'error', 'no-unreachable': 'error', 'no-dupe-else-if': 'error', 'no-empty-pattern': 'error', 'no-loss-of-precision': 'error', 'no-sparse-arrays': 'error', 'use-isnan': 'error', 'valid-typeof': 'error', 'no-unsafe-finally': 'error', 'no-unsafe-negation': 'error', 'eqeqeq': ['error', 'smart'], 'no-unused-vars': ['error', { args: 'none', caughtErrors: 'none', ignoreRestSiblings: true }] };
export default [
  { ignores: ['node_modules/**', 'public/js/vendor/**', '.worktrees/**', 'test-output/**'] },
  { files: ['**/*.js'], languageOptions: { ecmaVersion: 'latest', sourceType: 'module' }, linterOptions: { reportUnusedDisableDirectives: 'error' }, rules },
  { files: ['public/**/*.js'], languageOptions: { globals: globals.browser } },
  { files: ['server/**/*.js', 'test/**/*.js', 'tools/**/*.js', 'eslint.config.js'], languageOptions: { globals: globals.node } },
  { files: ['shared/**/*.js'], languageOptions: { globals: { structuredClone: 'readonly' } } },     // runs on both sides: only what both have
  { files: ['shared/protocol.js'], languageOptions: { globals: { Buffer: 'readonly' } } },     // only the server reads messages
  // These run pieces of code inside the browser page they drive.
  { files: ['tools/**/*.js', 'test/**/*.js'], languageOptions: { globals: { ...globals.node, ...globals.browser } } },
];
