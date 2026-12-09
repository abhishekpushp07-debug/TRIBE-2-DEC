import tseslint from "typescript-eslint";
import sonarjs from "eslint-plugin-sonarjs";
export default [
  { files: ["**/*.ts"], languageOptions: { parser: tseslint.parser } },
  { plugins: { sonarjs }, rules: {
      complexity: ["error", { max: 8, variant: "modified" }],
      "max-params": ["error", 3],
      "sonarjs/expression-complexity": ["error", { max: 3 }] } },
];
