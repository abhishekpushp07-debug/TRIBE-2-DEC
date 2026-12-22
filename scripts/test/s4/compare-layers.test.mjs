import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";

const tool = resolve("scripts/p001/compare-layers.ts");
const layers = ["harness", "api-unit", "mobile-unit", "worker", "api-integration"];
const file = "layer.test.mjs";
const message = "private failure detail";
const passed =
  '{"kind":"test","file":"layer.test.mjs","path":["green"],"status":"pass","skip":false,"todo":false}';
const failed = passed
  .replace("green", "old")
  .replace('"pass"', '"fail"')
  .replace("}", `,"failureType":"testCodeFailure","message":"${message}"}`);
const sample = `${passed}\n${failed}\n`;

/**
 * @param {string} cwd
 * @param {string[]} args
 * @returns {Promise<{code: number | string, stdout: string, stderr: string}>}
 */
function run(cwd, args) {
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  return new Promise((done) => {
    execFile(process.execPath, args, { cwd, env }, (error, stdout, stderr) => {
      done({ code: error === null ? 0 : (error.code ?? -1), stdout, stderr });
    });
  });
}

/** @param {import("node:test").TestContext} t */
async function fixture(t) {
  await assert.doesNotReject(stat(tool), "The five-layer comparator is required");
  const dir = await mkdtemp(join(tmpdir(), "s4-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  /** @param {string} side @param {string} layer @param {string} text */
  const put = (side, layer, text) => writeFile(join(dir, side, layer + ".jsonl"), text);
  await Promise.all(
    ["before", "after"].map(async (side) => {
      await mkdir(join(dir, side));
      await Promise.all(layers.map((layer) => put(side, layer, sample)));
    }),
  );
  const compare = () => run(dir, [tool, "before", "after"]);
  return { dir, compare, put };
}

test("R5a missing layers are refused on either side", async (t) => {
  const f = await fixture(t);
  await rm(join(f.dir, "before", "worker.jsonl"));
  assert.deepEqual(await f.compare(), {
    code: 2,
    stdout: "",
    stderr: "Invalid before worker report. Regenerate this layer.\n",
  });
  await f.put("before", "worker", sample);
  await rm(join(f.dir, "after", "api-integration.jsonl"));
  assert.deepEqual(await f.compare(), {
    code: 2,
    stdout: "",
    stderr: "Invalid after api-integration report. Regenerate this layer.\n",
  });
});

for (const [label, text] of Object.entries({
  empty: "",
  truncated: sample.slice(0, -1),
  broken: sample + message + "\n",
  duplicate: sample + passed + "\n",
  skipped: sample.replace('"skip":false', '"skip":true'),
  planned: sample.replace('"todo":false', '"todo":true'),
  nameless: sample.replace('["green"]', "[]"),
  absolute: sample.replace(file, "/private/detail"),
  badStatus: sample.replace('"pass"', '"lost"'),
  parent: sample.replace(file, ".."),
  directory: sample.replace(file, "nested/"),
  invalidName: sample.replace(file, "bad\\nname"),
  unknownFailure: sample.replace("testCodeFailure", "pass"),
  badKind: sample.replace('"test"', '"other"'),
  suiteOnly: sample.replaceAll('"test"', '"suite"'),
})) {
  test(`R5a invalid records never pass or leak details — ${label}`, async (t) => {
    const f = await fixture(t);
    await f.put("after", "mobile-unit", text);
    assert.deepEqual(await f.compare(), {
      code: 2,
      stdout: "",
      stderr: "Invalid after mobile-unit report. Regenerate this layer.\n",
    });
  });
}

/** @param {string} layer @param {string} name */
const key = (layer, name) => [layer, file, "test", [name]];
const inherited = layers.map((layer) => key(layer, "old"));
test("R5b unchanged runs tolerate order and redact failure messages", async (t) => {
  const f = await fixture(t);
  await f.put("after", "harness", `${failed}\n${passed}\n`);
  const r = await f.compare();
  assert.equal(r.code, 0);
  assert.deepEqual(JSON.parse(r.stdout), { before: 10, after: 10, inherited, changes: [] });
  assert.equal(r.stderr, "");
});

test("R5b name collisions do not hide a lost pass or a replacement at equal counts", async (t) => {
  const f = await fixture(t);
  await f.put("before", "worker", sample + passed.replace('["green"]', '["suite","name"]') + "\n");
  await f.put("after", "worker", sample + passed.replace("green", "suite › name") + "\n");
  const r = await f.compare();
  assert.equal(r.code, 1);
  const expected = [
    { key: ["worker", file, "test", ["suite", "name"]], before: "pass", after: "absent" },
    { key: key("worker", "suite › name"), before: "absent", after: "pass" },
  ];
  assert.deepEqual(JSON.parse(r.stdout), { before: 11, after: 11, inherited, changes: expected });
});

test("R5b fixed failures and new passing tests can proceed", async (t) => {
  const f = await fixture(t);
  await f.put(
    "after",
    "harness",
    [passed, passed.replace("green", "old"), passed.replace("green", "new"), ""].join("\n"),
  );
  const r = await f.compare();
  assert.equal(r.code, 0);
  assert.deepEqual(JSON.parse(r.stdout), {
    before: 10,
    after: 11,
    inherited: inherited.slice(1),
    changes: [
      { key: key("harness", "old"), before: "testCodeFailure", after: "pass" },
      { key: key("harness", "new"), before: "absent", after: "pass" },
    ],
  });
});

test("R5b new failures, changed failures and pass to fail all require review", async (t) => {
  const f = await fixture(t);
  await f.put(
    "after",
    "api-unit",
    [
      failed.replace('["old"]', '["green"]'),
      failed.replace("testCodeFailure", "hookFailed"),
      failed.replace(file, "second.mjs"),
      "",
    ].join("\n"),
  );
  const r = await f.compare();
  assert.equal(r.code, 1);
  assert.deepEqual(JSON.parse(r.stdout), {
    before: 10,
    after: 11,
    inherited: inherited.filter(([name]) => name !== "api-unit"),
    changes: [
      { key: key("api-unit", "green"), before: "pass", after: "testCodeFailure" },
      { key: key("api-unit", "old"), before: "testCodeFailure", after: "hookFailed" },
      {
        key: ["api-unit", "second.mjs", "test", ["old"]],
        before: "absent",
        after: "testCodeFailure",
      },
    ],
  });
  assert.equal(r.stdout.includes(message), false);
});

test("R5c real Node events retain a nested test under its suite", async (t) => {
  const f = await fixture(t);
  await writeFile(
    join(f.dir, file),
    'import { test, describe } from "node:test"; describe("group", () => { test("ok", () => {}); });',
  );
  const source = await run(f.dir, [
    "--test",
    "--test-reporter=" + resolve("scripts/suite-events.mjs"),
    file,
  ]);
  assert.equal(source.code, 0, source.stderr);
  await Promise.all(["before", "after"].map((side) => f.put(side, "worker", source.stdout)));
  const r = await f.compare();
  assert.equal(r.code, 0, r.stderr);
  assert.deepEqual(JSON.parse(r.stdout), {
    before: 10,
    after: 10,
    inherited: inherited.filter(([name]) => name !== "worker"),
    changes: [],
  });
});

test("R5a comparing a report directory with itself is invalid", async (t) => {
  const f = await fixture(t);
  assert.deepEqual(await run(f.dir, [tool, "before", "./before"]), {
    code: 2,
    stdout: "",
    stderr: "Supply separate before and after directories.\n",
  });
});
