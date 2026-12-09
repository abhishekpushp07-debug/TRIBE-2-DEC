import { readdirSync } from "node:fs";
import tseslint from "typescript-eslint";
import importX, { createNodeResolver } from "eslint-plugin-import-x";
const SRC = "apps/api/src";
const parts = readdirSync(SRC, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
const zones = parts.flatMap((a) => parts.filter((b) => b !== a).map((b) => ({ target: `./${SRC}/${a}`, from: `./${SRC}/${b}`, except: ["./api.ts"], message: "Fix: import ../" + b + "/api (D8)." })));
export default [
  { files: ["**/*.ts"], languageOptions: { parser: tseslint.parser }, plugins: { "import-x": importX },
    settings: { "import-x/resolver-next": [createNodeResolver({ extensions: [".ts", ".js"] })] },
    rules: { "import-x/no-restricted-paths": ["error", { zones }], "import-x/no-unresolved": "error" } },
];
