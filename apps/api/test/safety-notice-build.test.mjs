// VD-706.02: a kind of notice without its texts stops the build.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { after, test } from "node:test";
import ts from "typescript";
import { lab } from "../../../db/test/safety-kit.ts";
import { inBoth } from "../dist/src/drama/safety/notice-texts.js";

const db = await lab("textbuild");
after(() => db.close());
const SOURCE = join(import.meta.dirname, "../src/drama/safety/notice-texts.ts");
/** What the compiler says about the texts when their source reads like this. @param {string} text */
function build(text) {
  const options = {
    strict: true,
    noEmit: true,
    skipLibCheck: true,
    target: ts.ScriptTarget.ES2024,
  };
  const all = { ...options, module: ts.ModuleKind.CommonJS, types: [] };
  const host = ts.createCompilerHost(all);
  const read = host.readFile.bind(host);
  host.readFile = (path) => (path === SOURCE ? text : read(path));
  const program = ts.createProgram([SOURCE], all, host);
  return ts
    .getPreEmitDiagnostics(program)
    .map((d) => ts.flattenDiagnosticMessageText(d.messageText, " "));
}
test("every kind the table of notices takes has its texts, and the build stops when one is taken out", async () => {
  const [row] = await db.admin(
    "select pg_get_constraintdef(oid) as list from pg_constraint where conname = 'notices_kind_check'",
  );
  const source = await readFile(SOURCE, "utf8");
  /** @param {string} kind @returns {kind is import("../dist/src/drama/safety/notice-texts.js").Kind} */
  const written = (kind) => source.includes(`\n  ${kind}: {\n`);
  const listed = [...String(row?.list).matchAll(/'([a-z_]+)'::text/g)].map((m) => String(m[1]));
  const kinds = listed.filter(written);
  assert.deepEqual(kinds, listed, "each stands in the file");
  assert.ok(kinds.length >= 11, kinds.join());
  const place = { targetKind: "episode", drama: "T", episode: 1, second: 5, count: 1 };
  const about = { ...place, rule: "violence", until: null, detail: null, left: null, level: null };
  for (const kind of kinds) {
    const said = inBoth({ kind, ...about, createdAt: new Date(), appealUntil: null, appeal: null });
    assert.ok(said.en.body.length > 20 && said.hi.body.length > 20, kind);
  }
  assert.deepEqual(build(source), []);
  for (const kind of kinds) {
    const without = source.replace(new RegExp(`^  ${kind}: \\{[^]*?^  \\},\\n`, "mu"), "");
    assert.notEqual(without, source, `${kind} stands in the file`);
    assert.match(build(without).join("\n"), new RegExp(`'${kind}' is missing`), kind);
  }
});
