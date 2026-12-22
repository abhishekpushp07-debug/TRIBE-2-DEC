// Contract generation (P002 I): the OpenAPI document comes from the API's own operation table, and the typed clients
// are generated from that document. All are committed; `check` regenerates them in memory and lists every drift.
import { createRequire } from "node:module";
import { join } from "node:path";
import { clientFiles } from "../../../scripts/contracts/files.ts";
const require = createRequire(import.meta.url);
export const ROOT = join(import.meta.dirname, "..");
export const REPO = join(ROOT, "..", "..");
export function currentDoc() { return require(join(REPO, "apps", "api", "dist", "src", "openapi.js")).buildOpenApi(); }
/** Every client file by its path from the repository's root. */
export const generated = (doc) => clientFiles(doc, Object.keys(require(join(REPO, "packages", "policy", "dist", "index.js")).ERROR_CODES));
export const stable = (o) => JSON.stringify(o, null, 2) + "\n";
