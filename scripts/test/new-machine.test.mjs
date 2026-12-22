// The one command that makes a machine ready (scripts/new-machine.sh), in a throwaway checkout.
// Whatever would install, fetch or start something is a stub that writes its call down; only git
// is real, between two local folders. A command that is not named here is "not found".
//   node --test scripts/test/new-machine.test.mjs
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { once } from "node:events";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readlinkSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";

const ROOT = join(import.meta.dirname, "../..");
const REAL =
  "basename bash cat chmod cmp cp dirname git ln mkdir mktemp mv readlink rm sed sh tail touch";
/** A password as the env file holds one, built from pieces: the secret scan reads this file too. */
const PASSWORD = ["postgresql://u", "canary-9@h/db"].join(":");

/** A stub writes down its call and the settings it was given, then prints a password. */
const stub = (body = "") => `#!/bin/sh
me=$(basename "$0")
echo "$me" "$@" $PGDATA $PGPORT $PGAPP_ENV $TESTDB_TEMPLATE $ANDROID_HOME >> "$CALLS"
echo "${PASSWORD}"
[ "$FAIL" != "$me" ] || { echo "it broke at ${PASSWORD}" >&2; exit 3; }
${body}
`;
const COMMANDS = {
  // What apt-get installs is from then on in $HAVE, which is on the path.
  "apt-get": stub('[ "$1" = update ] || for p; do touch "$HAVE/$p"; chmod +x "$HAVE/$p"; done'),
  make: stub("mkdir -p .venv-lint/bin"),
  npm: stub("mkdir -p node_modules/.bin && echo tsc > node_modules/.bin/tsc"),
  npx: stub(),
  javac: '#!/bin/sh\n[ -e "$HAVE/openjdk-21-jdk-headless" ] && echo "javac 21.0.9"\n',
  node: "#!/bin/sh\necho v22.1.0\n",
  python3: '#!/bin/sh\n[ -e "$HAVE/python3-openpyxl" ]\n',
};
const CHECKOUT = {
  ".gitignore": "node_modules/\n/.venv-lint\n",
  "apps/android/gradlew": stub(),
  "package-lock.json": "{}\n",
  "packages/store/package.json": "{}\n",
  "scripts/p001/android-sdk.sh": stub(),
  "scripts/pg-bootstrap.sh": stub(),
  "scripts/pg-install.sh": stub(),
  "scripts/test-db.sh": stub(),
};

/** @param {string} dir @param {Record<string, string>} files */
function put(dir, files) {
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text, { mode: 0o755 });
  }
}

/** A bare machine: a shallow clone of three commits, Node 22 first on the path and 24 beside it.
 * @param {import("node:test").TestContext} t */
function machine(t) {
  const top = mkdtempSync(join(tmpdir(), "new-machine-"));
  t.after(() => {
    rmSync(top, { recursive: true, force: true });
  });
  const [main, home] = [join(top, "checkout"), join(top, "home")];
  for (const dir of ["bin", "have", "home", "tmp"]) mkdirSync(join(top, dir));
  for (const name of REAL.split(" ")) symlinkSync(join("/usr/bin", name), join(top, "bin", name));
  put(join(top, "stubs"), COMMANDS);
  put(join(top, "node24"), { node: "#!/bin/sh\necho v24.1.0\n" });
  /** @param {string} cwd @param {string[]} args */
  const git = (cwd, ...args) =>
    execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.invalid", ...args], {
      cwd,
      encoding: "utf8",
      env: { PATH: process.env.PATH, HOME: home },
    }).trim();
  const origin = join(top, "origin");
  put(origin, CHECKOUT);
  symlinkSync(join(ROOT, "scripts/new-machine.sh"), join(origin, "scripts/new-machine.sh"));
  git(origin, "init", "-q", "-b", "tribe");
  git(origin, "add", ".");
  for (const word of ["one", "two", "three"]) git(origin, "commit", "-qm", word, "--allow-empty");
  git(top, "clone", "-q", "--depth", "1", `file://${origin}`, main);

  /** @param {string[]} args @param {Record<string, string>} [extra] */
  const run = (args, extra = {}) => {
    const [CALLS, HAVE] = [join(top, "calls"), join(top, "have")];
    writeFileSync(CALLS, "");
    const PATH = [join(top, "stubs"), HAVE, join(top, "bin")].join(":");
    const NODE24 = join(top, "node24");
    const env = { PATH, HOME: home, TMPDIR: join(top, "tmp"), CALLS, HAVE, NODE24, ...extra };
    const script = join(main, "scripts/new-machine.sh");
    const r = spawnSync("/usr/bin/bash", [script, ...args], { cwd: top, encoding: "utf8", env });
    assert.equal(`${r.stdout}${r.stderr}`.includes("canary"), false, "a password was printed");
    const steps = [...r.stdout.matchAll(/^ *\d+ s {2}(.+)$/gmu)].map((line) => line[1]);
    const calls = readFileSync(CALLS, "utf8").split("\n").filter(Boolean);
    return { status: r.status, out: r.stdout, err: r.stderr, steps, calls };
  };
  return { top, main, git, run };
}

/** The packages that check.yml builds; of the two it looks for first, this checkout has one. */
function parts() {
  const yml = readFileSync(join(ROOT, ".github/workflows/check.yml"), "utf8");
  const always = /parts=\(([^)]+)\)/u.exec(yml)?.[1];
  const maybe = /for p in ([^;]+);/u.exec(yml)?.[1]?.split(" ");
  assert.ok(always !== undefined && maybe?.includes("packages/store") === true);
  return `${always} packages/store`;
}

/** A server on a port of its own. @param {import("node:test").TestContext} t */
async function listen(t) {
  const server = createServer();
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const address = server.address();
  assert.ok(address !== null && typeof address === "object");
  return { port: String(address.port), close: () => server.close() };
}

const INSTALL = "apt-get install -y -qq --no-install-recommends";
const DATABASE = ["pg-install.sh", "pg-bootstrap.sh", "test-db.sh"];

test("a bare machine gets every part in order, each with its seconds; a second run installs nothing", (t) => {
  const { main, git, run } = machine(t);
  const first = run([]);
  assert.equal(first.status, 0, first.err);
  const every = [...DATABASE, `npx tsc -b ${parts()}`];
  assert.deepEqual(first.calls, [
    "npm ci --no-audit --no-fund --loglevel=error",
    "make -s lint-tools",
    "apt-get update -qq",
    `${INSTALL} ffmpeg python3-openpyxl`,
    ...every,
  ]);
  const steps = "git history,npm packages,lint tools,ffmpeg and openpyxl,PostgreSQL 18,build";
  assert.equal(first.steps.join(), steps);
  assert.equal(git(main, "rev-list", "--count", "HEAD"), "3");
  const second = run([]);
  assert.deepEqual([second.status, second.steps.join()], [0, steps], second.err);
  assert.deepEqual(second.calls, ["make -s lint-tools", ...every]);
});

test("a changed lock is installed again", (t) => {
  const { main, run } = machine(t);
  run([]);
  put(main, { "package-lock.json": '{ "changed": true }\n' });
  assert.equal(run([]).calls[0], "npm ci --no-audit --no-fund --loglevel=error");
});

test("the first step that fails stops it with one line that names the step and the reason", (t) => {
  const { run } = machine(t);
  const cases = {
    npm: "npm packages",
    make: "lint tools",
    "apt-get": "ffmpeg and openpyxl",
    "pg-install.sh": "PostgreSQL 18",
    "pg-bootstrap.sh": "PostgreSQL 18",
    "test-db.sh": "PostgreSQL 18",
    npx: "build",
  };
  for (const [FAIL, step] of Object.entries(cases)) {
    const r = run([], { FAIL });
    assert.equal(r.status, 1, FAIL);
    assert.equal(r.calls.at(-1)?.split(" ")[0], FAIL, "nothing runs after it");
    assert.match(r.err, new RegExp(`^new-machine: ${step} failed .*it broke at .*\\n$`, "u"));
  }
});

test("Node 24 goes first on the path, and a machine without it is told so", (t) => {
  const { top, run } = machine(t);
  const r = run([], { NODE24: join(top, "none") });
  assert.deepEqual([r.status, r.calls, r.err.split("\n").length], [1, [], 2], r.err);
  assert.match(r.err, /Node 24/u);
});

test("a lane is a worktree with hard links, the linked lint tools and a cluster of its own, and says what to export", async (t) => {
  const { top, main, git, run } = machine(t);
  run([]);
  const { port, close } = await listen(t);
  close();
  const r = run(["lane", "feed-2", port]);
  assert.equal(r.status, 0, r.err);
  const lane = join(top, "tribe-feed-2");
  assert.equal(git(lane, "rev-parse", "--abbrev-ref", "HEAD"), "feed-2");
  assert.equal(git(lane, "rev-parse", "HEAD"), git(main, "rev-parse", "HEAD"));
  const [ours, theirs] = [main, lane].map((dir) => statSync(join(dir, "node_modules/.bin/tsc")));
  assert.equal(ours?.ino, theirs?.ino);
  assert.equal(readlinkSync(join(lane, ".venv-lint")), join(main, ".venv-lint"));
  const own = `/tmp/tribe-pg-feed-2 ${port} /tmp/tribe-pg-feed-2.env tribe_template_feed2`;
  const cluster = ["pg-bootstrap.sh", "test-db.sh"].map((script) => `${script} ${own}`);
  assert.deepEqual(r.calls, [...cluster, `npx tsc -b ${parts()} ${own}`]);
  const lines = r.out.split("\n").filter((line) => /^(cd|export) /u.test(line));
  const show = 'pwd; command -v node; echo "$PGDATA $PGPORT $PGAPP_ENV $TESTDB_TEMPLATE"';
  const seen = execFileSync("/usr/bin/bash", ["-c", [...lines, show].join("\n")]).toString();
  assert.equal(seen, `${lane}\n${join(top, "node24/node")}\n${own}\n`);
});

test("a second run of a lane keeps what its builder did there", async (t) => {
  const { top, git, run } = machine(t);
  run([]);
  const { port, close } = await listen(t);
  close();
  assert.equal(run(["lane", "feed", port]).status, 0);
  const lane = join(top, "tribe-feed");
  put(lane, { "mine.txt": "mine\n", "node_modules/mine.txt": "mine\n" });
  git(lane, "add", "mine.txt");
  git(lane, "commit", "-qm", "mine");
  const mine = git(lane, "rev-parse", "HEAD");
  const r = run(["lane", "feed", port]);
  assert.equal(r.status, 0, r.err);
  assert.equal(git(lane, "rev-parse", "HEAD"), mine);
  assert.equal(readFileSync(join(lane, "node_modules/mine.txt"), "utf8"), "mine\n");
});

test("a wrong call, a taken port and a machine that is not set up make nothing", async (t) => {
  const { top, run } = machine(t);
  const { port } = await listen(t);
  const lane = join(top, "tribe-feed");
  const early = run(["lane", "feed", port]);
  assert.deepEqual([early.status, early.calls], [1, []]);
  assert.match(early.err, /^new-machine: .*bash scripts\/new-machine\.sh first.*\n$/u);
  run([]);
  const taken = run(["lane", "feed", port]);
  assert.deepEqual([taken.status, taken.calls], [1, []]);
  assert.match(taken.err, new RegExp(`^new-machine: .*port ${port} is taken.*\\n$`, "u"));
  const wrong = [
    "lane",
    "lane feed",
    "lane Feed_2 5440",
    "lane feed 80",
    "lane feed x",
    "--androi",
  ];
  for (const line of wrong) {
    const r = run(line.split(" "));
    assert.deepEqual([r.status, r.calls], [2, []], line);
    assert.match(r.err, /^usage: /u);
  }
  assert.equal(existsSync(lane), false);
});

test("--android installs what is missing and builds once, with two workers and a heap of 2 GB", (t) => {
  const { top, run } = machine(t);
  const sdk = join(top, "home/android-sdk");
  const build = "--no-daemon --max-workers=2 -Dorg.gradle.jvmargs=-Xmx2g";
  const every = [
    `android-sdk.sh ${sdk}`,
    `gradlew --version ${sdk}`,
    `gradlew ${build} :app:assembleDebug :app:testDebugUnitTest ${sdk}`,
  ];
  const first = run(["--android"]);
  assert.equal(first.status, 0, first.err);
  const tools = ["apt-get update -qq", `${INSTALL} openjdk-21-jdk-headless unzip`];
  assert.deepEqual(first.calls, [...tools, ...every]);
  assert.equal(
    first.steps.join(),
    "JDK 21 and unzip,Android SDK,Gradle,debug build and unit tests",
  );
  assert.match(first.out, new RegExp(`^export ANDROID_HOME=${sdk}$`, "mu"));
  assert.ok(first.out.includes(`./gradlew --offline ${build}`));
  assert.deepEqual(run(["--android"]).calls, every);
});
