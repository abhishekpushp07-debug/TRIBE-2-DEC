import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { copyFile, mkdir, mkdtemp, readdir, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { isDeepStrictEqual, promisify } from "node:util";

const cli = "plan/tools/builders-plan.py";
const csv = "plan/05-builders-all.csv";
const md = "plan/05-builders-all.md";
const workbook = "prices.xlsx";
const xlsx = ["--xlsx", workbook];

/** @param {string} cwd */
async function files(cwd) {
  const paths = await readdir(cwd, { recursive: true, withFileTypes: true });
  return Promise.all(
    paths
      .filter((entry) => entry.isFile())
      .map(async (entry) => {
        const path = join(entry.parentPath, entry.name);
        const { mtimeNs, ctimeNs, size } = await stat(path, { bigint: true });
        return [path, mtimeNs, ctimeNs, size];
      }),
  );
}

/** @param {import("node:test").TestContext} t */
async function fixture(t) {
  const cwd = await mkdtemp(join(tmpdir(), "plan-check-"));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  await mkdir(join(cwd, "plan/tools"), { recursive: true });
  await copyFile(cli, join(cwd, cli));
  /** @param {string} path @param {string} text */
  const put = (path, text) => writeFile(join(cwd, path), text);
  await put("plan/progress.csv", 'id,title,status,commit\nP005-A.B,"Test, जाँच",todo,\n');
  await put("plan/crucial-units.csv", "unit,crucial\nP005,yes\n");
  await put("plan/04-builders-P001-P004.md", "# Unused for P005\n");
  /** @param {string[]} args */
  const python = (args) => promisify(execFile)("python3", ["-IB", ...args], { cwd });
  /** @param {string[]} args @param {number} code */
  async function check(args, code) {
    const before = await files(cwd);
    /** @type {Promise<{code: number | string, stderr: string}>} */
    const pending = new Promise((finish) => {
      execFile("python3", ["-IB", ...args], { cwd }, (err, _stdout, stderr) => {
        finish({ code: err?.code ?? 0, stderr });
      });
    });
    const result = await pending;
    assert.ok(isDeepStrictEqual(await files(cwd), before), "the check changed the fixture");
    assert.equal(result.code, code, result.stderr);
    return result.stderr;
  }
  return { cwd, put, python, check };
}

test("X8 checks fresh text without touching it or requiring workbook support", async (t) => {
  const f = await fixture(t);
  await f.python(["-S", cli]);
  assert.equal(await f.check(["-S", cli, "--check"], 0), "");
});

test("X8 names stale and absent text without repairing either", async (t) => {
  const f = await fixture(t);
  await f.python([cli]);
  await f.put(csv, "stale");
  await rm(join(f.cwd, md));
  assert.equal(await f.check([cli, "--check"], 1), "Plan 05 drift: CSV, Markdown\n");
});

test("X8 checks a workbook without saving and catches formula and sheet edits", async (t) => {
  const f = await fixture(t);
  await f.python([cli, ...xlsx]);
  const args = [cli, "--check", ...xlsx];
  assert.equal(await f.check(args, 0), "");
  const load = "from openpyxl import load_workbook; w=load_workbook('prices.xlsx'); ";
  await f.python(["-c", load + "w.properties.title='New metadata'; w.save('prices.xlsx')"]);
  assert.equal(await f.check(args, 0), "");
  await f.python(["-c", load + "w['Summary']['C7']='=1'; w.save('prices.xlsx')"]);
  assert.equal(await f.check([cli, ...xlsx, "--check"], 1), "Plan 05 drift: workbook\n");
  await f.python([
    "-c",
    load + "w['Summary']['C7']='=C5-C6'; w['Summary'].title='Old'; w.save('prices.xlsx')",
  ]);
  assert.equal(await f.check(args, 1), "Plan 05 drift: workbook\n");
});

test("X8 rejects a missing or corrupt workbook and invalid arguments without writes", async (t) => {
  const f = await fixture(t);
  await f.python([cli]);
  const args = [cli, ...xlsx, "--check"];
  assert.equal(await f.check(args, 1), "Plan 05 drift: workbook\n");
  assert.equal(await f.check(["-S", ...args], 1), "--xlsx requires openpyxl\n");
  await f.put(workbook, "broken");
  assert.equal(await f.check(args, 1), "Plan 05 drift: workbook\n");
  await f.check([cli, "--chec"], 2);
  await f.check([cli, "--check", "--xlsx"], 2);
});

test("X9 counts this ledger and dates the historical budget without changing its inputs", async (t) => {
  const f = await fixture(t);
  await f.put(
    "plan/progress.csv",
    [
      "id,title,status,commit",
      "P005-A.B,Test runner,todo,",
      "P005-A.C,Test harness,done,",
      "P005-A.D,Test policy,blocked,",
      "",
    ].join("\n"),
  );
  await f.python([cli, ...xlsx]);
  const result = await f.python([
    "-c",
    [
      "from openpyxl import load_workbook",
      "s = load_workbook('prices.xlsx', read_only=True)['Summary']",
      "for address in ('B11', 'B2', 'B7', 'C5', 'C6', 'C7', 'C8'): print(s[address].value)",
      "print(open('plan/05-builders-all.md').read())",
    ].join("\n"),
  ]);
  const [title, label, balance, budget, spent, formula, reserve, ...text] =
    result.stdout.split("\n");
  assert.equal(title, "The whole build (3 pockets; 1 done)");
  const snapshot = "Historical budget snapshot from 12 Dec 2026, superseded by D-230.";
  assert.equal(label, snapshot + " Blue = input, yellow = key lever.");
  assert.equal(balance, "Balance on 12 Dec 2026 $");
  assert.deepEqual([budget, spent, formula, reserve], ["10000", "1003.38", "=C5-C6", "1078"]);
  assert.ok(text.join("\n").includes(snapshot));
});
