// VD-304.02 and VD-304.06: the check is one small file that runs at the supplier and here, and no way to write a path gets by it.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { test } from "node:test";
import ts from "typescript";
import { checkSite, targetOf } from "../../../db/test/check-lab.ts";
import { store, SUPPLIERS } from "../../../db/test/edge-lab.ts";

/** @typedef {import("../../../db/test/check-lab.ts").CheckSite} Site */
/** @typedef {import("typescript").Node} Node */
const ROOT = new URL("../../../", import.meta.url);
const K = ts.SyntaxKind;
/** What the supplier's language does not have (its page of December 2026), beside what `foreign` looks at more closely. */
const LACKS = new Set([
  K.ForOfStatement,
  K.SpreadElement,
  K.SpreadAssignment,
  K.ObjectBindingPattern,
  K.ArrayBindingPattern,
  K.ClassDeclaration,
  K.QuestionDotToken,
  K.YieldExpression,
  K.ExportKeyword,
  K.BigIntLiteral,
]);
/** @param {Node} node */
const lacking = (node) => {
  const text = node.getText();
  if (LACKS.has(node.kind)) return true;
  if (ts.isRegularExpressionLiteral(node)) return !/\/[gi]*$/u.test(text) || text.includes("(?<");
  if (ts.isArrowFunction(node)) return node.modifiers !== undefined; // no async arrow
  return ts.isParameter(node) && node.initializer !== undefined;
};
/** Every piece of a program that the supplier's language lacks, and every module it asks for. @param {string} code */
const read = (code) => {
  /** @type {{ foreign: string[], modules: string[] }} */
  const found = { foreign: [], modules: [] };
  const look = (/** @type {Node} */ node) => {
    if (lacking(node)) found.foreign.push(`${K[node.kind]}: ${node.getText()}`);
    if (ts.isImportDeclaration(node)) found.modules.push(node.moduleSpecifier.getText());
    if (ts.isCallExpression(node) && /^(?:import|require)$/u.test(node.expression.getText()))
      found.modules.push(node.getText());
    ts.forEachChild(node, look);
  };
  look(ts.createSourceFile("check.js", code, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS));
  return found;
};

test("VD-304.02 the check is one small file in the supplier's own language, and the double runs the very bytes that are sent", async () => {
  assert.ok(existsSync(new URL("apps/edge/check.ts", ROOT)), "the check stands in one file");
  const { packed } = await import(new URL("scripts/drama/edge-rules.ts", ROOT).href);
  const code = await packed();
  assert.ok(Buffer.byteLength(code) <= 10_240, `${Buffer.byteLength(code)} bytes`);
  // The supplier has four modules: cloudfront, crypto, querystring and buffer.
  assert.deepEqual(read(code), { foreign: [], modules: ["'cloudfront'"] });
  const other = read(
    'for (const a of [...b]) c?.d((e = 1) => /f/u); import("node:fs"); require("fs");',
  );
  assert.deepEqual([other.foreign.length, other.modules.length], [5, 2], "it would be seen");
  const sum = createHash("sha256").update(code).digest("hex");
  for (const supplier of SUPPLIERS)
    assert.equal((await checkSite(supplier)).edge.rules(), sum, supplier);
});

const up = (/** @type {string} */ text) => text.toUpperCase();
/** `at` is the folder that a good pass opens, `to` a file that it does not name. @type {Record<string, (at: string, to: string) => string[]>} */
const TRICKS = {
  dots: (at, to) => [
    `${at}../../${to}`,
    `${at}x/../../../${to}`,
    `${at}./../../${to}`,
    `/./${to}`,
    `/p/../${to}`,
    `${at}.../${to}`,
    `${at}..;/..;/${to}`,
    `/${to}/.`,
    `/${to}/..`,
    `/${to.replace("/", "/./")}`,
    `/x/../${to}`,
    `${at}../../${to}/../../${to}`,
    `/${to}.`,
    `/${to}/../x.m4s`,
  ],
  "coded dots": (at, to) => [
    `${at}%2e%2e/%2e%2e/${to}`,
    `${at}%2E%2E/%2E%2E/${to}`,
    `${at}.%2e/%2e./${to}`,
    `${at}%252e%252e/%252e%252e/${to}`,
    `${at}..%2f..%2f${to}`,
    `${at}%2e%2e%2f%2e%2e%2f${to}`,
    `${at}%c0%ae%c0%ae/%c0%ae%c0%ae/${to}`,
    `${at}%u002e%u002e/%u002e%u002e/${to}`,
    `/%2e/${to}`,
    `/${to.replace(".", "%2e")}`,
    `/${encodeURIComponent(to)}`,
    `/%${to.charCodeAt(0).toString(16)}${to.slice(1)}`,
    `${at}%2e%2e/%2e%2e/${encodeURIComponent(to)}`,
    `/${to}%2e`,
  ],
  "double slashes": (at, to) => [
    `//${to}`,
    `///${to}`,
    `/${to.replaceAll("/", "///")}`,
    `/${to.replace(/\/(?=[^/]+$)/u, "//")}`,
    `${at}/../../${to}`,
    `${at}..//..//${to}`,
    `/${to}/`,
    `/${to}//`,
    `//edge/${to}`,
    `/p//${to.slice(2)}`,
    `${at}/${to}`,
    `/%2f${to}`,
    `/${to}%2f`,
    `//${to}//`,
  ],
  "back slashes": (at, to) => [
    `${at}..\\..\\${to}`,
    `\\${to}`,
    `/\\${to}`,
    `/${to.replaceAll("/", "\\")}`,
    `${at}%5c..%5c..%5c${to}`,
    `${at}..%5c..%5c${to}`,
    `/${to.replace("/", "%5c")}`,
    `/${to}\\`,
    `/${to}%5c`,
    `/\\..\\${to}`,
    `${at}..\\../${to}`,
    `/${to.replace(/\/(?=[^/]+$)/u, "\\\\")}`,
    `/${to.replace("/", "\\/")}`,
    `/%5C${to}`,
  ],
  "capital letters": (at, to) => [
    `/${up(to)}`,
    `/${up(to.slice(0, 1))}${to.slice(1)}`,
    `/${to.replace(/[^/]+$/u, up)}/x.m4s`,
    `/${to.replace(/\.\w+$/u, up)}`,
    `/${to.replace(/\/(?=[^/]+$)/u, "/A")}`,
    `/${to.replace(/\w(?=\w*\.\w+$)/u, "M")}`,
    `/${to.replace(/(?<=\/)[^/]+/u, up)}/x.M3U8`,
    `/${to}/MASTER.M3U8`,
    `/${to}/A.m4s`,
    `/P/../${to}`,
    `${up(at)}${to}`,
    `${up(at)}../../${to}`,
    `${at}${up(to)}`,
    `${at}A/../../../${to}`,
  ],
  "zero bytes": (at, to) => [
    `/${to}%00`,
    `/${to}%00.jpg`,
    `/${to.replace("/", "/%00")}`,
    `/%00${to}`,
    `/${to}\0`,
    `/${to}\0.jpg`,
    `${at}%00/../../../${to}`,
    `${at}\0../../${to}`,
    `/${to.replace(".", "%00.")}`,
    `/${to}%2500`,
    `/${to}%09`,
    `/${to}%20`,
    `/${to}%0d%0a`,
    `/${to}\t`,
  ],
  "very long names": (at, to) => [
    `/${to}${"a".repeat(200)}`,
    `/${to}/${"a".repeat(1000)}.m4s`,
    `${at}${"a".repeat(4000)}/../../../${to}`,
    `${at}${"../".repeat(2000)}${to}`,
    `/${"/".repeat(7000)}${to}`,
    `${at}${"%2e%2e/".repeat(900)}${to}`,
    `/${to}?${"x".repeat(7000)}`,
    `/${to}/${"b/".repeat(3000)}c.m4s`,
    `/${"p/".repeat(3000)}${to}`,
    `/${to}.${"m4s".repeat(500)}`,
    `/${to.replace("/", `/${"0".repeat(5000)}`)}`,
    `${at}${"x".repeat(65)}.m4s/${to}`,
    `/${to}${"%61".repeat(2000)}`,
    `/${to.replace(".", `${"y".repeat(300)}.`)}`,
  ],
  others: (_at, to) => [`/${to};.m4s`, `/${to}*`],
};
/** The path with the signed words of a good pass: before it at one supplier, behind it at the other. @param {Site} s @returns {(path: string) => string} */
const passed = (s) => {
  const [path = "", query = ""] = targetOf(s.pass(), "").split("?");
  const before = path.slice(0, path.indexOf("/p/"));
  if (query === "") return (trick) => before + trick;
  return (trick) => `${trick}${trick.includes("?") ? "&" : "?"}${query}`;
};

test("VD-304.06 trick paths open nothing: 500 with a valid pass and 500 without, at both suppliers, no store read, no fault", async () => {
  for (const supplier of SUPPLIERS) {
    const s = await checkSite(supplier);
    const wanted = [
      `p/${s.drama}/${s.locked}/master.m3u8`,
      `p/${s.drama}/${s.locked}/360/000.m4s`,
      "p/another-drama/secret.mp4",
      "m/master/secret.mp4",
      "edge/blocked.json",
    ];
    for (const to of wanted.slice(2)) await store.putJson(to, "{}");
    const at = `/p/${s.drama}/`;
    const all = Object.values(TRICKS).flatMap((of) => wanted.flatMap((to) => of(at, to)));
    assert.equal(new Set(all).size, 500, "each is another path");
    const bare = (/** @type {string} */ path) => path;
    for (const sign of [passed(s), bare])
      for (const path of all) {
        const { status, body } = await s.ask(sign(path));
        assert.ok(status >= 400 && status < 500, `${supplier} ${status}: ${path.slice(0, 200)}`);
        assert.equal(body.length, 0, path.slice(0, 200));
      }
    assert.deepEqual([s.edge.stats.reads, s.edge.stats.hits], [0, 0], "the store is never asked");
  }
});
