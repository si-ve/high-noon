// Only the rules that catch real breakage: a name that does not exist, one declared twice, one left over.
import globals from 'globals';

const rules = { 'no-undef': 'error', 'no-redeclare': 'error', 'no-unused-vars': ['error', { args: 'none', caughtErrors: 'none', ignoreRestSiblings: true }] };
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
