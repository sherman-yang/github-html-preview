import js from '@eslint/js';
import globals from 'globals';

export default [
  { ignores: ['node_modules/', 'dist/', 'test/.tmp/', 'extension/vendor/'] },
  js.configs.recommended,
  { languageOptions: { globals: { ...globals.browser, chrome: 'readonly' } } },
  { files: ['test/**', 'scripts/**', '*.js'], languageOptions: { globals: globals.node } },
  // bridge.js is one function expression; the viewer turns it into a call.
  { files: ['extension/bridge.js'], rules: { 'no-unused-expressions': 'off' } },
];
