import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import {
  copyFile,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rm,
  symlink,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { promisify } from "node:util";

const tool = resolve("scripts/unit-new.ts");
const files = ["brief.md", "plan.md", "spec.md", "tasks.md"];
const unit = "P010-A06";
const ledgers = ["plan/05-builders-all.csv", "plan/progress.csv", "docs/books/CROSSWALK.md"];

/** @param {import("node:test").TestContext} t */
async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), "unit-new-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  await Promise.all(
    ["specs", "plan", "docs/books"].map((dir) => mkdir(join(root, dir), { recursive: true })),
  );
  await Promise.all(ledgers.map((file) => copyFile(file, join(root, file))));
  const specs = join(root, "specs");
  return { root, specs, target: join(specs, unit) };
}

/** @param {string} root @param {string[]} args */
function generate(root, ...args) {
  return promisify(execFile)(process.execPath, [tool, ...args], { cwd: root });
}

/** @param {string} dir */
function readDraft(dir) {
  return Promise.all(files.map((file) => readFile(join(dir, file), "utf8")));
}

test("creates the four draft files for exactly one feature, with source pages and ledger stages", async (t) => {
  const { root, target } = await fixture(t);
  await generate(root, unit);
  assert.deepEqual((await readdir(target)).sort(), files);
  const docs = await readDraft(target);
  const golden = await readDraft("specs/P007-A02");
  for (const [index, body] of docs.entries()) {
    assert.ok(body.includes(unit));
    assert.doesNotMatch(body, /A04|A02|P007|\[x\]|PIN|OTP/);
    assert.deepEqual(
      body.match(/^## .+$/gm),
      golden[index]?.match(/^## (?!Generator acceptance|Factory preparation).+$/gm),
    );
  }
  const [brief = "", , , tasks = ""] = docs;
  assert.ok(brief.includes("A06 Public profile and privacy controls | 087-094 | S17 (121-125)"));
  assert.ok(brief.includes("plan/builder-checklist.md"));
  assert.deepEqual(
    tasks.match(/P010-A\.2[A-Z]/g),
    Array.from("ABCDEFGHIJKLMNOPQRSTUVWXYZ", (x) => "P010-A.2" + x),
  );
  assert.match(tasks, /P010-A\.2E .*L1.*head.*RED, test 9 \(migration\)/);
  assert.match(tasks, /## S2 .*\n.*P010-A\.2H /);
  assert.match(tasks, /## S3 .*\n.*P010-A\.2R /);
  assert.match(tasks, /## Converge and close\n.*P010-A\.2Y /);
});

test("keeps both additional A02 pockets after the outbox and before convergence", async (t) => {
  const { root, specs } = await fixture(t);
  await generate(root, "P007-A02");
  const tasks = await readFile(join(specs, "P007-A02/tasks.md"), "utf8");
  assert.deepEqual(
    tasks.match(/P007-A\.\w+/g),
    [...Array.from("ABCDEFGHIJKLMNOP"), "OTP", "PIN", ...Array.from("QRSTUVWXYZ")].map(
      (x) => "P007-A." + x,
    ),
  );
});

test("refuses malformed, unknown and ambiguous requests before writes", async (t) => {
  const { root, specs } = await fixture(t);
  await Promise.all(
    [[], [unit, "extra"], ["../P010-A06"], ["P010"], ["P010-A02"], ["P010-phase"]].map((args) =>
      assert.rejects(generate(root, ...args), {
        code: 2,
        stderr: "usage: node scripts/unit-new.ts <ledger feature, e.g. P010-A06>\n",
      }),
    ),
  );
  assert.deepEqual(await readdir(specs), []);
});

test("protects an existing unit on repeat or simultaneous requests", async (t) => {
  const { root, target } = await fixture(t);
  const pair = await Promise.allSettled([generate(root, unit), generate(root, unit)]);
  assert.deepEqual(pair.map((item) => item.status).sort(), ["fulfilled", "rejected"]);
  const draft = join(target, "spec.md");
  await writeFile(draft, "hand edited");
  await assert.rejects(generate(root, unit), {
    code: 1,
    stderr: "unit-new: specs/P010-A06 already exists\n",
  });
  assert.equal(await readFile(draft, "utf8"), "hand edited");
});

test("refuses inconsistent ledgers and unsafe parent folders before writes", async (t) => {
  const { root, specs } = await fixture(t);
  const progress = join(root, "plan/progress.csv");
  const text = await readFile(progress, "utf8");
  await writeFile(progress, text.replace("P010-A.2H,", "P010-A.2J,"));
  await assert.rejects(generate(root, unit), {
    code: 1,
    stderr: "unit-new: inconsistent feature ledgers\n",
  });
  assert.deepEqual(await readdir(specs), []);
  await writeFile(progress, text);
  await rm(specs, { recursive: true });
  await symlink("plan", specs);
  await assert.rejects(generate(root, unit), {
    code: 1,
    stderr: "unit-new: specs must be a directory, not a link\n",
  });
  assert.deepEqual((await readdir(join(root, "plan"))).sort(), [
    "05-builders-all.csv",
    "progress.csv",
  ]);
});

test("refuses a missing source reference or a broken builder assignment", async (t) => {
  const { root, specs } = await fixture(t);
  const book = join(root, "docs/books/CROSSWALK.md");
  const source = await readFile(book, "utf8");
  const refusal = { code: 1, stderr: "unit-new: inconsistent feature ledgers\n" };
  await writeFile(book, source.replace("| P010 | A06 ", "| P010 | OTHER "));
  await assert.rejects(generate(root, unit), refusal);
  await writeFile(book, source);
  const builders = join(root, "plan/05-builders-all.csv");
  const plan = await readFile(builders, "utf8");
  await writeFile(builders, plan.replace(/(P010-A\.2E,.*?,L1,)head,/, "$1unknown,"));
  await assert.rejects(generate(root, unit), refusal);
  assert.deepEqual(await readdir(specs), []);
});
