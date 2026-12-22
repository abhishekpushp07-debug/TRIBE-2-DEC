// VD-718.02: who sends without the question does not compile.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";

const ROOT = join(import.meta.dirname, "../../..");
/** Compiles a file that sends in one way; returns what the compiler says. @param {string} what */
function compiled(what) {
  const dir = mkdtempSync(join(tmpdir(), "consent-"));
  after(() => {
    rmSync(dir, { recursive: true, force: true });
  });
  const from = join(ROOT, "apps/worker/src");
  writeFileSync(
    join(dir, "caller.ts"),
    `import { allowed, service } from "${from}/safety/consent";
import type { PushMessage, PushSender } from "${from}/social/sender";
type Base = Parameters<typeof allowed>[0];
export const go = async (c: Base, send: PushSender, messages: PushMessage[], signal: AbortSignal) => send(${what}, signal);
export { service };`,
  );
  const options = {
    composite: false,
    noEmit: true,
    typeRoots: [join(ROOT, "node_modules/@types")],
  };
  writeFileSync(
    join(dir, "tsconfig.json"),
    JSON.stringify({
      extends: join(ROOT, "tsconfig.base.json"),
      compilerOptions: { ...options, rewriteRelativeImportExtensions: true },
      files: ["caller.ts"],
    }),
  );
  const run = spawnSync(join(ROOT, "node_modules/.bin/tsc"), ["-p", dir], { encoding: "utf8" });
  return { status: run.status, said: run.stdout };
}

test("a sender takes only what the question let through: a caller that skips it stops the build", () => {
  const good = compiled('await allowed(c, "messages", messages)');
  assert.deepEqual([good.status, good.said], [0, ""]);
  const skips = compiled("messages");
  assert.notEqual(skips.status, 0);
  assert.match(
    skips.said,
    /caller\.ts\(4,\d+\): error TS2345: Argument of type 'PushMessage\[\]'/u,
  );
  const own = compiled("service(messages)");
  assert.deepEqual(
    [own.status, own.said],
    [0, ""],
    "a notice about the person's own things is named",
  );
});
