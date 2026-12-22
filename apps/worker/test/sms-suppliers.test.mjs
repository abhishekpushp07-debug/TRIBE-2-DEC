// VD-122.10 and VD-122.11: two suppliers in their order, and the settings a worker refuses to start with.
import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { test } from "node:test";
import { TestClock } from "@tribe/policy";
import { startWorker } from "../../../db/test/outbox-kit.ts";
import { smsSender } from "../dist/src/sms/api.js";

const given = { to: "+919000000003", code: "135790" };
/** A desk where the answer to a message is cut off after it was taken. */
const CUT = 0;
/** A supplier that answers with a status the test can change. It keeps what it was sent. @param {import("node:test").TestContext} t @param {number} status */
async function desk(t, status) {
  /** @type {{ key: string | undefined, body: Record<string, unknown> }[]} */
  const seen = [];
  const made = { status, seen, url: "" };
  const server = createServer((request, response) => {
    let text = "";
    request.on("data", (part) => (text += String(part)));
    request.on("end", () => {
      const asked = decodeURIComponent(String(request.url).split("/status/")[1] ?? "");
      if (asked === "") seen.push({ key: request.headers.authorization, body: JSON.parse(text) });
      if (asked === "" && made.status === CUT) return request.socket.destroy();
      const has = seen.some(({ body }) => body.op_key === asked) ? 200 : 404;
      response.statusCode = made.status === CUT ? has : made.status;
      return response.end();
    });
  });
  t.after(() => server.close());
  await once(server.listen(0, "127.0.0.1"), "listening");
  const address = server.address();
  assert.ok(address !== null && typeof address === "object");
  made.url = `http://127.0.0.1:${String(address.port)}`;
  return made;
}
/** Two suppliers, the sender over them, and what it says in the log. @param {import("node:test").TestContext} t @param {[number, number]} statuses */
async function pair(t, statuses) {
  const [first, second] = [await desk(t, statuses[0]), await desk(t, statuses[1])];
  const clock = new TestClock("2026-12-22T00:00:00Z");
  /** @type {unknown[]} */
  const lines = [];
  const log = (/** @type {unknown[]} */ ...line) => lines.push(line);
  const urls = { SMS_URL: [first.url, second.url].join(), SMS_API_KEY: "key-1,key-2" };
  const sender = smsSender({ SMS_PROVIDER: "http", ...urls }, { loopback: true, clock, log });
  const send = (/** @type {string} */ id) => sender.send({ id, kind: "code", ...given });
  const asked = () => [first.seen.length, second.seen.length];
  return { first, second, clock, lines, sender, send, asked };
}

test("a supplier that is down rests for a minute, one line says so, and then it is the first again", async (t) => {
  const { first, second, clock, lines, send, asked } = await pair(t, [503, 200]);
  await send("one");
  await send("two");
  assert.deepEqual(asked(), [1, 2]);
  assert.deepEqual(second.seen[0], {
    key: "Bearer key-2",
    body: { op_key: "one", kind: "code", ...given },
  });
  assert.deepEqual(lines, [["sms_supplier_down", { supplier: 1 }]]);
  first.status = 200;
  clock.advance(59_000);
  await send("three");
  assert.deepEqual(asked(), [1, 3]);
  clock.advance(1000);
  await send("four");
  assert.deepEqual(asked(), [2, 3]);
});

test("a number that the first supplier refuses goes to the second, and the first goes on", async (t) => {
  const { lines, send, asked } = await pair(t, [422, 200]);
  await send("one");
  await send("two");
  assert.deepEqual(asked(), [2, 2]);
  assert.deepEqual(lines, []);
});

test("a supplier whose answer was lost says that it has the message, and the second sends nothing", async (t) => {
  const { sender, send, asked } = await pair(t, [CUT, 200]);
  await send("one");
  assert.deepEqual(asked(), [1, 0]);
  assert.equal(await sender.has?.("one"), true);
});

test("with both down a try fails without a name in it, and the next one asks both again", async (t) => {
  const { second, sender, send, asked } = await pair(t, [500, 500]);
  await assert.rejects(send("one"), { message: "SMS_FAILED" });
  assert.equal(await sender.has?.("one"), false);
  second.status = 200;
  await send("two");
  assert.deepEqual(asked(), [2, 2]);
});

const http = { SMS_PROVIDER: "http", SMS_URL: "https://private-synthetic.test", SMS_API_KEY: "k" };
/** @type {[string, Record<string, string>][]} */
const refused = [
  ["SMS_PROVIDER", { SMS_PROVIDER: "test" }],
  ["SMS_PROVIDER", { SMS_PROVIDER: "private-synthetic" }],
  ["SMS_URL", { ...http, SMS_URL: "" }],
  ["SMS_URL", { ...http, SMS_URL: "http://private-synthetic.test" }],
  ["SMS_API_KEY", { ...http, SMS_API_KEY: "" }],
  [
    "SMS_API_KEY",
    { ...http, SMS_URL: "https://a.test,https://b.test", SMS_API_KEY: "private-synthetic" },
  ],
];
test("a worker whose database is on another machine never runs the test sender, and names the setting that is wrong", async (t) => {
  for (const [setting, env] of refused) {
    const url = "postgresql://app_worker:x@192.0.2.1:5432/none";
    const { child, out } = startWorker(t, url, { CA_CERT: "synthetic", ...env });
    /** @type {unknown[]} */
    const [code] = await once(child, "exit", { signal: AbortSignal.timeout(15_000) });
    assert.equal(code, 1, setting);
    assert.match(out(), new RegExp(`"error":"Invalid ${setting}"`, "u"));
    assert.equal(out().includes("private-synthetic"), false);
  }
});
