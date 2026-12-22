// S4 R2/R3. Read committed text only. Each reviewed edit must occur exactly
// once except for the scanner's parallel reporting and counting pipelines.
import assert from "node:assert/strict";
import { git, validCommit } from "./layer-inputs.ts";

const prefix = "legacy/emergent-v1/";
const filters = "grep -v -E '^\\./(backend|frontend|mobile)/'";
const removed = [
  "backend/",
  "frontend/",
  "mobile/",
  "test_reports/",
  "scripts/legacy-probe.sh P002",
  "scripts/legacy-counts.py P001",
  "scripts/mobile-lint.mjs P001-A.SUITE",
  "scripts/mobile-switch.sh P006",
  "scripts/test/mobile-lint.test.mjs P001-A.SUITE",
  "scripts/test/mobile-switch.test.mjs P001-A.SUITE",
];

function replace(text: string, from: string, to = "") {
  const pieces = text.split(from);
  assert.equal(pieces.length, 2);
  return pieces.join(to);
}

function changeLine(text: string, line: string, prefix = "") {
  const rows = text.split("\n");
  const at = rows.indexOf(line);
  assert.ok(at >= 0 && at === rows.lastIndexOf(line));
  if (prefix === "") rows.splice(at, 1);
  else rows[at] = prefix + line;
  return rows.join("\n");
}

const edits: Record<string, (text: string) => string> = {
  Makefile(text) {
    assert.match(text, /^\t@npm ci\b/mu);
    const install = /^\t@cd mobile && yarn install --frozen-lockfile[^\n]*\n/mu.exec(text);
    assert.ok(install);
    return replace(text, install[0]);
  },
  "package.json"(text) {
    assert.ok(text.includes("node --test packages/validators/dist/*.test.js mobile/src/core/"));
    const location = replace(text, "backend/, frontend/ and mobile/", prefix);
    return replace(
      replace(location, " mobile/tsconfig.core.json"),
      " mobile/src/core/dist/core/*.test.js && node scripts/mobile-lint.mjs mobile > /dev/null",
    );
  },
  "gate.config.json"(text) {
    for (const path of ["apps/api/src/", "packages/validators/src/", "scripts/"]) {
      assert.ok(text.includes(JSON.stringify(path)));
    }
    let next = text;
    for (const name of ["app.json", "app/", "package.json", "src/"]) {
      next = changeLine(next, '  "mobile/' + name + '",');
    }
    return next;
  },
  ".gitignore"(text) {
    let next = text;
    for (const path of ["mobile/.expo/", "mobile/.metro-cache/", "backend/exports/"]) {
      next = changeLine(next, path, prefix);
    }
    return next;
  },
  "scripts/lint/skip.txt"(text) {
    assert.match(text, /^legacy\/$/mu);
    let next = text;
    for (const line of removed) next = changeLine(next, line);
    return next;
  },
  "scripts/summaries.mjs": (text) =>
    replace(text, '"packages", "mobile"].flatMap(testFiles)', '"packages"].flatMap(testFiles)'),
  "scripts/secret-scan.sh"(text) {
    const blocks = text.split(filters);
    assert.equal(blocks.length, 3);
    return blocks.join(filters.replace("(backend", prefix + "(backend"));
  },
};

async function verify(args: string[]) {
  const [first, last] = args;
  assert.ok(args.length === 2 && first !== undefined && last !== undefined);
  const preflight = first === "--parent";
  const parent = preflight ? last : first;
  assert.ok(validCommit(parent) && validCommit(last));
  const paths = Object.keys(edits);
  if (!preflight) {
    assert.equal(await git("rev-list", "-1", "--parents", last), last + " " + parent + "\n");
    assert.equal(
      await git("diff", "--no-ext-diff", "--no-renames", "--summary", parent, last, "--", ...paths),
      "",
    );
  }
  await Promise.all(
    Object.entries(edits).map(async ([path, edit]) => {
      const text = await git("show", parent + ":" + path);
      assert.ok(!text.includes("\uFFFD"));
      const expected = edit(text);
      assert.doesNotMatch(
        expected,
        /(?:^|[\s"'])(?:\.\/)?(?:backend|frontend|mobile|test_reports)\//mu,
      );
      if (!preflight) assert.equal(await git("show", last + ":" + path), expected);
    }),
  );
  console.log(JSON.stringify({ [preflight ? "parent" : "transition"]: true, files: paths.length }));
}

try {
  await verify(process.argv.slice(2));
} catch (failure) {
  if (!(failure instanceof Error)) throw failure;
  console.error("Plumbing mismatch. Check the parent and planned edits.");
  process.exitCode = 2;
}
