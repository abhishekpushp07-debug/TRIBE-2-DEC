import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { chmod, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { promisify } from "node:util";

const tool = resolve("scripts/p001/plumbing.ts");
const scanner = "scripts/secret-scan.sh";
const skipList = "scripts/lint/skip.txt";
const rejected = {
  code: 2,
  stdout: "",
  stderr: "Plumbing mismatch. Check the parent and planned edits.\n",
};

/** @param {boolean} active */
function build(active) {
  const prefix = active ? "" : "legacy/emergent-v1/";
  const expo = active
    ? " mobile/src/core/dist/core/*.test.js && node scripts/mobile-lint.mjs mobile > /dev/null"
    : "";
  return {
    Makefile:
      "install:\n\t@npm ci\n" +
      (active ? "\t@cd mobile && yarn install --frozen-lockfile\n" : "") +
      "build:\n\t@npm run -s build\n",
    "package.json": JSON.stringify({
      description:
        "Legacy apps in " +
        (active ? "backend/, frontend/ and mobile/" : prefix) +
        " are not workspaces.",
      scripts: {
        build: "tsc -b packages/validators apps/api" + (active ? " mobile/tsconfig.core.json" : ""),
        "test:mobile-unit": "node --test packages/validators/dist/*.test.js" + expo,
      },
    }),
  };
}

const appOnly = [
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

/** @param {boolean} active */
function snapshot(active) {
  const prefix = active ? "" : "legacy/emergent-v1/";
  const mobile = active
    ? ["mobile/app.json", "mobile/app/", "mobile/package.json", "mobile/src/"]
    : [];
  const directories = ["scripts/test", "tests", "apps", "packages"];
  if (active) directories.push("mobile");
  const filter = "grep -v -E '^\\./" + prefix + "(backend|frontend|mobile)/'";
  const skip = active ? appOnly : [];
  return {
    ...build(active),
    "gate.config.json": JSON.stringify(
      {
        production: ["apps/api/src/", ...mobile, "packages/validators/src/", "scripts/"],
        exempt: [],
      },
      null,
      1,
    ),
    ".gitignore": ["mobile/.expo/", "mobile/.metro-cache/", "backend/exports/"]
      .map((x) => prefix + x + "\n")
      .join(""),
    [skipList]: ["legacy/", ...skip, "apps/api/src/log.ts P004", ""].join("\n"),
    "scripts/summaries.mjs":
      "const corpus = [" +
      directories.map((x) => JSON.stringify(x)).join(", ") +
      "].flatMap(testFiles);\n",
    [scanner]:
      "report | " + filter + " | sed output\ncount | " + filter + " | wc -l\nliteral | wc -l\n",
  };
}

/** @param {import("node:test").TestContext} t */
async function fixture(t) {
  const cwd = await mkdtemp(join(tmpdir(), "s4-plumbing-"));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  /** @param {...string} args */
  const git = (...args) =>
    promisify(execFile)(
      "git",
      [
        "-c",
        "user.name=Fixture",
        "-c",
        "user.email=test@localhost",
        "-c",
        "core.fileMode=true",
        ...args,
      ],
      { cwd },
    );
  await git("init", "-q");
  /** @param {ReturnType<typeof snapshot>} files */
  async function save(files) {
    await Promise.all(
      Object.entries(files).map(async ([path, text]) => {
        const target = join(cwd, path);
        await mkdir(dirname(target), { recursive: true });
        await writeFile(target, text);
      }),
    );
    await git("add", ".");
    await git("commit", "-qm", "plumbing fixture");
    return (await git("rev-parse", "HEAD")).stdout.trim();
  }
  /** @param {string} parent @param {string} child */
  const check = (parent, child) =>
    new Promise((finish) => {
      execFile(process.execPath, [tool, parent, child], { cwd }, (err, stdout, stderr) => {
        finish({ code: err?.code ?? 0, stdout, stderr });
      });
    });
  return { cwd, save, check };
}

test("R3 accepts the parent and the exact plumbing transition", async (t) => {
  const f = await fixture(t);
  const before = await f.save(snapshot(true));
  const after = await f.save(snapshot(false));
  await writeFile(join(f.cwd, "extra"), "later");
  assert.deepEqual(await f.check(before, await f.save(snapshot(false))), rejected);
  assert.deepEqual(await f.check("--parent", before), {
    code: 0,
    stdout: '{"parent":true,"files":7}\n',
    stderr: "",
  });
  assert.deepEqual(await f.check(before, after), {
    code: 0,
    stdout: '{"transition":true,"files":7}\n',
    stderr: "",
  });
});

test("R3 refuses a missing parent rule, changed mode or wrong parent", async (t) => {
  const f = await fixture(t);
  const incomplete = snapshot(true);
  incomplete[scanner] = incomplete[scanner].replace("grep -v -E", "cat");
  const wrong = await f.save(incomplete);
  assert.deepEqual(await f.check("--parent", wrong), rejected);
  const before = await f.save(snapshot(true));
  await chmod(join(f.cwd, "Makefile"), 0o755);
  const after = await f.save(snapshot(false));
  assert.deepEqual(await f.check(before, after), rejected);
  assert.deepEqual(await f.check(wrong, after), rejected);
});

/** @param {import("node:test").TestContext} t
 * @param {keyof ReturnType<typeof snapshot>} path @param {[string, string]} edit */
async function refuse(t, path, [from, to]) {
  const f = await fixture(t);
  const before = await f.save(snapshot(true));
  const changed = snapshot(false);
  assert.ok(changed[path].includes(from));
  changed[path] = changed[path].replace(from, to);
  assert.deepEqual(await f.check(before, await f.save(changed)), rejected);
}

test("R2 R3 refuse an old build path or a lost active check", async (t) => {
  await refuse(t, "Makefile", ["npm ci", "npm ci && cd mobile"]);
  await refuse(t, "package.json", ["apps/api", "mobile/tsconfig.core.json"]);
  await refuse(t, "package.json", ["validators/dist", "other/dist"]);
  await refuse(t, "gate.config.json", ["apps/api/src/", "mobile/src/"]);
  await refuse(t, ".gitignore", ["backend/exports/", "backend/"]);
  await refuse(t, skipList, ["legacy/", "legacy/\napps/"]);
  await refuse(t, "scripts/summaries.mjs", ['"packages"', '"mobile"']);
});

test("R3 refuses a scanner gap or a widened exemption", async (t) => {
  await refuse(t, scanner, ["legacy/emergent-v1/", ""]);
  await refuse(t, scanner, ["frontend|mobile", "frontend|mobile|test_reports"]);
  await refuse(t, scanner, ["literal |", "literal | grep -v legacy |"]);
});
