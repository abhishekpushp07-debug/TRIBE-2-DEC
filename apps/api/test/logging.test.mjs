import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { promisify } from "node:util";
import { redact, redactText } from "../dist/src/log.js";

const run = promisify(execFile);
const marker = "private-synthetic-value";

/** @param {string} program */
async function output(program) {
  const { stdout, stderr } = await run(process.execPath, ["--input-type=module", "-e", program], {
    cwd: new URL("../dist/src/", import.meta.url),
  });
  assert.equal(stderr, "");
  return stdout.trim().split("\n");
}

test("P002-A.J request logs only name registered routes and match response IDs", async () => {
  const lines = await output(`
    import assert from "node:assert/strict";
    import { randomUUID } from "node:crypto";
    import { EventEmitter } from "node:events";
    import { correlation } from "./http.js";
    for (const route of [undefined, { path: "/items/:id" }]) {
      const input = route ? randomUUID().toUpperCase() : "private-synthetic-value";
      const req = { route, path: "/items/private-synthetic-value", method: "GET",
        headers: { "x-correlation-id": input } };
      const res = Object.assign(new EventEmitter(), { locals: {}, statusCode: route ? 200 : 404,
        setHeader(key, value) { assert.equal(key, "x-correlation-id"); this.trace = value; } });
      correlation()(req, res, () => {
        assert.equal(res.trace, res.locals.correlationId);
        if (route) assert.equal(res.trace, input.toLowerCase());
        else assert.match(res.trace, /^[a-f0-9-]{36}$/u);
        console.log(res.trace);
        res.emit("close");
      });
    }
  `);
  assert.equal(lines.length, 4);
  assert.equal(lines.join("").includes(marker), false);
  const [id, missing, next, matched] = lines;
  assert.ok(id !== undefined && missing !== undefined);
  assert.ok(next !== undefined && matched !== undefined);
  assert.partialDeepStrictEqual(JSON.parse(missing), { route: "[unmatched]", correlationId: id });
  assert.partialDeepStrictEqual(JSON.parse(matched), { route: "/items/:id", correlationId: next });
  assert.notEqual(id, next);
});

test("P002-A.J PIN and device fields are dropped at every depth without hiding public facts", () => {
  const fields = [
    "pin",
    "newPin",
    "currentPin",
    "code",
    "device",
    "deviceSecret",
    "token",
    "cookie",
  ];
  const sensitive = Object.fromEntries(fields.map((key) => [key, marker]));
  const result = redact({ metadata: [sensitive], ok: true });
  const hidden = Object.fromEntries(fields.map((key) => [key, "[redacted]"]));
  assert.deepEqual(result, { metadata: [hidden], ok: true });
});

test("P002-A.J depth limits discard private branches, including cycles and hooks", () => {
  const child = { toJSON: () => marker, note: "safe" };
  const item = { branch: { token: marker }, child };
  assert.equal(JSON.stringify(redact(item, 5)).includes(marker), false);
  assert.equal(JSON.stringify(redact({ child })).includes(marker), false);
  const loop = {};
  Object.defineProperty(loop, "next", { value: loop, enumerable: true });
  assert.doesNotThrow(() => JSON.stringify(redact(loop)));
});

test("P002-A.J a six digit code or international phone is masked while trace IDs stay intact", () => {
  const digits = "123".repeat(2);
  const trace = randomUUID().slice(0, -12) + digits.repeat(2);
  const phone = "+358" + digits;
  const hidden = redactText("code " + digits + " phone " + phone);
  assert.equal(hidden.includes(digits), false);
  assert.equal(hidden.includes("+358"), false);
  assert.deepEqual(redact({ correlationId: trace }), { correlationId: trace });
  assert.equal(redactText("Bearer " + trace).includes(trace), false);
});

test("P002-A.J startup failures only report the known configuration classifications", async () => {
  const logModule = await import("../dist/src/log.js");
  assert.ok("bootFailure" in logModule, "Startup errors need safe classifications");
  const lines = await output(`
    import { bootFailure } from "./log.js";
    import assert from "node:assert/strict";
    assert.equal(typeof bootFailure, "function");
    for (const key of ["DATABASE_URL", "TRUST_PROXY_HOPS", "CA_CERT"]) {
      bootFailure(new Error("Invalid " + key));
    }
    bootFailure(new Error("Invalid CA_CERT private-synthetic-value"));
    bootFailure({ message: "private-synthetic-value" });
  `);
  assert.equal(lines.length, 5);
  assert.equal(lines.join("").includes(marker), false);
  const expected = [
    "Invalid DATABASE_URL",
    "Invalid TRUST_PROXY_HOPS",
    "Invalid CA_CERT",
    "INTERNAL",
    "INTERNAL",
  ];
  for (const [index, line] of lines.entries()) {
    assert.partialDeepStrictEqual(JSON.parse(line), { msg: "boot_failed", error: expected[index] });
  }
});

test("P002-A.J each current account event propagates the response ID", async () => {
  const file = new URL("../src/auth.ts", import.meta.url);
  const text = await readFile(file, "utf8");
  const events = text.match(/log\("(?:auth_refused|signed_in)", \{[^}]+\}/gu) ?? [];
  assert.equal(events.length, 3);
  for (const event of events) assert.match(event, /correlationId: res\.locals\.correlationId/u);
  const main = await readFile(new URL("../src/main.ts", import.meta.url), "utf8");
  assert.match(main, /bootFailure\(e\)/u);
});
