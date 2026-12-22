// VD-624.02: every reason that stops a creator has one guide. The codes are read from the programs that say them, so a new one
// without a guide turns this red by its name.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import * as policy from "../dist/index.js";

const root = new URL("../../../", import.meta.url);
/** @param {string} folder @param {RegExp} name */
const texts = (folder, name) =>
  readdirSync(new URL(folder, root))
    .filter((file) => name.test(file) && !file.includes(".down."))
    .map((file) => readFileSync(new URL(`${folder}/${file}`, root), "utf8"))
    .join("\n");
/** @param {string} text @param {RegExp} form */
const found = (text, form) => [...text.matchAll(form)].map(([, code]) => String(code));

const THROWN = /new Refus(?:ed|al)\(\s*"([A-Z_]+)"/gu;
const api = (/** @type {string} */ lane) => texts(`apps/api/src/drama/${lane}`, /\.ts$/u);
const notices = readFileSync(new URL("apps/api/src/drama/safety/notice-words.ts", root), "utf8");
const RULES = notices.slice(notices.indexOf("const RULES"), notices.indexOf("const OTHER"));
const media = texts("apps/worker/src/media", /\.ts$/u);
const migrations = texts("db/migrations", /\.sql$/u);
const from = migrations.indexOf("insert into app.clocks");
const CLOCKS = migrations.slice(from, migrations.indexOf(") as t (c, d", from));
const slots = readFileSync(
  new URL("apps/api/src/drama/catalogue/contract-episodes.ts", root),
  "utf8",
);
const HELD = slots.slice(slots.indexOf("const HeldTexts"), slots.indexOf("description:"));
const DATABASE = readFileSync(new URL("apps/api/src/drama/shared.ts", root), "utf8");

/** Who says a code to a creator, and how many different ones there are at the least. @type {[string, string[], number][]} */
const SOURCES = [
  ["uploads", found(api("uploads"), THROWN), 9],
  [
    "releases",
    [...found(api("catalogue"), THROWN), ...found(api("catalogue"), /then '([A-Z_]+)'/gu)],
    13,
  ],
  ["rules of the database", found(DATABASE, /^ {2}T[A-Z]\d{3}: "([A-Z_]+)"/gmu), 17],
  [
    "looks at a file",
    [...found(media, THROWN), ...found(media, /"(TOO_QUIET|CONVERSION_FAILED)"/gu)],
    12,
  ],
  ["the check of words", found(HELD, /"([A-Z]+)"/gu), 6],
  ["checks of its content", found(migrations, /'(SAFETY_[A-Z]+|JUDGE_AWAY)'/gu), 4],
  ["strikes, holds and notices", found(RULES, /^ {2}([a-z_]+): both/gmu), 14],
  ["cases", found(CLOCKS, /^ {2}\('([a-z_]+)'/gmu), 18],
  ["the Studio's home", [...Object.keys(policy.MENDS), ...policy.WAITS], 25],
  ["the Studio's own calls", found(api("studio"), THROWN), 0],
];
/** What tells a program and not a creator, or is answered where it stands: a form, a page to load again, a pause to wait. And the
 * kinds of case that a notice never names (0036). */
const NOT_A_REASON = new Set([
  ..."NOT_FOUND VALIDATION_FAILED IDEMPOTENCY_KEY_REQUIRED PRECONDITION_REQUIRED".split(" "),
  ..."FORBIDDEN RATE_LIMITED LIST_LIMIT REQUEST_OPEN child_safety underage delete_account".split(
    " ",
  ),
]);

test("every reason code of uploads, checks, releases, codes and strikes has its guide, and every guide a name of its own", () => {
  assert.equal(policy.GUIDES.length, 25);
  assert.equal(new Set(policy.GUIDES).size, 25);
  const without = [];
  for (const [who, codes, least] of SOURCES) {
    const all = new Set(codes);
    assert.ok(all.size >= least, `${who}: only ${String(all.size)} codes were found`);
    for (const code of all)
      if (!NOT_A_REASON.has(code) && policy.guideOf(code) === undefined)
        without.push(`${who}: ${code}`);
  }
  assert.deepEqual(without, []);
  for (const code of policy.REASONS)
    assert.ok(
      policy.GUIDES.some((name) => name === policy.guideOf(code)),
      code,
    );
  assert.equal(policy.guideOf("A_CODE_WE_DO_NOT_KNOW"), undefined);
  assert.equal(policy.guideOf("constructor"), undefined);
});
