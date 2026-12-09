import local from "./local-plugin.ts";
export default [{ plugins: { local }, rules: { "local/no-evil": "error", "no-var": "error" } }];
