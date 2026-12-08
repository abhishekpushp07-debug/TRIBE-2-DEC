// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

// REQ-5: colours come only from the canonical tokens in src/design/. A literal hex, rgb() or hsl() colour in any
// other screen or component file fails lint.
const COLOUR = '/^\\s*(#[0-9a-fA-F]{3,8}|rgba?\\(|hsla?\\()/';
const MESSAGE = 'Literal colour: use a token from src/design (tribe-design §3).';

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*'],
  },
  {
    files: ['app/**/*.{js,jsx,ts,tsx}', 'src/**/*.{js,jsx,ts,tsx}'],
    ignores: ['src/design/**'],
    rules: {
      'no-restricted-syntax': [
        'error',
        { selector: `Literal[value=${COLOUR}]`, message: MESSAGE },
        { selector: `TemplateElement[value.raw=${COLOUR}]`, message: MESSAGE },
      ],
    },
  },
]);
