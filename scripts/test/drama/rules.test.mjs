// VD-717.04: every code of the code base leads to one paragraph of the rules, in both languages and with an example.
import assert from "node:assert/strict";
import { globSync } from "node:fs";
import { test } from "node:test";
import { ROOT, check, copyOf } from "./tree.ts";

const SCRIPT = "rules-check.ts";
const CATALOGUE = "packages/policy/src/index.ts";
const HINDI = "docs/legal/community.hi.md";
const ENGLISH = "docs/legal/community.en.md";
const READ = [
  "packages/policy/src/{index,paragraphs}.ts",
  "packages/policy/src/words/api.ts",
  "docs/legal/*.md",
  "db/migrations/*.sql",
  "apps/worker/src/media/*.ts",
  "apps/api/src/drama/catalogue/*.ts",
  "apps/api/src/drama/safety/notice-texts.ts",
  "apps/web/public/legal/rules.html",
];
const FILES = READ.flatMap((place) => globSync(place, { cwd: ROOT }));

test("VD-717.04 0 codes without a paragraph in both languages, 0 dead links", () => {
  const { status, said } = check(SCRIPT);
  assert.match(said.at(-1) ?? "", /^rules-check: \d{2,3} codes, 20 paragraphs, 0 problems$/u);
  assert.deepEqual([status, said.length], [0, 1]);
  const [, codes = "0"] = /(\d+) codes/u.exec(said[0] ?? "") ?? [];
  assert.ok(Number(codes) > 100, "the catalogue, the holds, the file reasons and the legal clocks");
});

test("VD-717.04 a new code without a paragraph stops the build, wherever it is written", (t) => {
  const { dir, edit } = copyOf(t, FILES);
  assert.equal(check(SCRIPT, dir).status, 0, "the copy itself is clean");
  /** @type {[string, [string, string], string][]} */
  const plants = [
    [
      CATALOGUE,
      ["  INTERNAL: {", '  NEW_REFUSAL: { status: 409, title: "x" },\n  INTERNAL: {'],
      "NEW_REFUSAL",
    ],
    [
      "db/migrations/0032_comments.sql",
      ["'BLOCKED', 'CHILD')", "'BLOCKED', 'CHILD', 'NEW_HOLD')"],
      "NEW_HOLD",
    ],
    [
      "db/migrations/0023_media_rules.sql",
      ["then 'JUDGE_AWAY'", "then 'NEW_REVIEW'"],
      "NEW_REVIEW",
    ],
    [
      "db/migrations/0035_safety_cases.sql",
      ["('spam', ", "('new_category', '7 days', 5, false, false, true, 'x'), ('spam', "],
      "new_category",
    ],
    [
      "apps/worker/src/media/inspect.ts",
      ['new Refused("CODEC")', 'new Refused("NEW_FAULT")'],
      "NEW_FAULT",
    ],
  ];
  for (const [file, [from, to], code] of plants) {
    edit(file, (text) => {
      assert.ok(text.includes(from), `${file} holds ${from}`);
      return text.replace(from, to);
    });
    const { status, said } = check(SCRIPT, dir);
    assert.deepEqual([status, said[0]], [1, `${file}: ${code} has no paragraph`]);
    edit(file);
  }
});

test("VD-717.04 a paragraph that one language lacks, one without an example and a link to nowhere are named", (t) => {
  const { dir, edit } = copyOf(t, FILES);
  /** @type {[string, [string | RegExp, string], RegExp][]} */
  const plants = [
    [HINDI, ["{#strikes}", ""], /^docs\/legal\/community\.hi\.md: no paragraph strikes$/u],
    [
      ENGLISH,
      [/Example: "Watch my page".*/u, ""],
      /^docs\/legal\/community\.en\.md: comments has no example$/u,
    ],
    [
      "packages/policy/src/paragraphs.ts",
      ["  strikes: ", "  nowhere: "],
      /: no paragraph nowhere$/u,
    ],
  ];
  for (const [file, [from, to], expected] of plants) {
    edit(file, (text) => text.replace(from, to));
    const { status, said } = check(SCRIPT, dir);
    assert.equal(status, 1);
    assert.match(said[0] ?? "", expected);
    edit(file);
  }
});
