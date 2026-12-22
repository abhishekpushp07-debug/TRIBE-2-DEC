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
// VD-713.05: whoever sees a drama sees whether AI made it. An answer shows one by its card (a title with a language or a cover)
// or by episodes to play or to keep, and then has to have the member ai_made.
const showsDrama = ({ title, language, cover, episodes }) => {
  const episode = episodes?.items?.properties ?? {};
  return Boolean((title && (language || cover)) || (episode.number && (episode.play || episode.path)));
};
export function unlabelled(doc) {
  const missing = [];
  const visit = (schema, at) => {
    if (typeof schema !== "object" || schema === null) return;
    if (showsDrama(schema.properties ?? {}) && !schema.required?.includes("ai_made")) missing.push(at);
    for (const part of [schema.items, ...Object.values(schema.properties ?? {})]) visit(part, at);
  };
  for (const [path, item] of Object.entries(doc.paths ?? {})) for (const [method, op] of Object.entries(item))
    for (const [status, answer] of Object.entries(op.responses ?? {}))
      if (status.startsWith("2")) visit(answer.content?.["application/json"]?.schema, `${method.toUpperCase()} ${path}`);
  return missing;
}
export const stable = (o) => JSON.stringify(o, null, 2) + "\n";
