import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import pg from "pg";
import { ContextRefused, resolveContext, withActor } from "../../apps/api/dist/src/db.js";

const record = () => ({ actorId: "a" + randomUUID().slice(1), sessionEpoch: 1 });
/** @param {unknown} value */
function refused(value, message = "malformed session") {
  assert.throws(
    () => resolveContext(value),
    (error) => error instanceof ContextRefused && error.message === message,
  );
}
/** @param {unknown} value */
function accepted(value) {
  /** @type {ReturnType<typeof resolveContext> | undefined} */
  let data;
  assert.doesNotThrow(() => {
    data = resolveContext(value);
  });
  assert.ok(data);
  return data;
}

test("F exact session records contain no hidden or extra identity fields", () => {
  refused(Object.defineProperty(record(), "staff", { value: false }));
  refused({ ...record(), [Symbol("role")]: "staff" });
  refused({ ...record(), role: "staff" });
  refused({ "actorId,sessionEpoch": 1 });
  refused({ actorId: record().actorId });
  refused({ sessionEpoch: 1 });
});

test("F resolving a session never invokes getters or proxy handlers", () => {
  let calls = 0;
  const source = record();
  for (const field of /** @type {const} */ (["actorId", "sessionEpoch"])) {
    const value = Object.defineProperty(record(), field, {
      enumerable: true,
      get() {
        calls++;
        return source[field];
      },
    });
    refused(value);
  }
  refused(
    new Proxy(source, {
      getPrototypeOf(target) {
        calls++;
        return Reflect.getPrototypeOf(target);
      },
      ownKeys(target) {
        calls++;
        return Reflect.ownKeys(target);
      },
    }),
  );
  const revoked = Proxy.revocable(source, {});
  revoked.revoke();
  refused(revoked.proxy);
  assert.equal(calls, 0);
});

test("F only plain records with two visible data fields are accepted", () => {
  refused(Object.assign(Object.create({}), record()));
  refused(Object.assign(new Date(0), record()));
  for (const key of ["actorId", "sessionEpoch"]) {
    refused(Object.defineProperty(record(), key, { enumerable: false }));
  }
  const source = record();
  for (const actorId of [null, 4, "", source.actorId.toUpperCase(), source.actorId + " "]) {
    refused({ ...source, actorId });
  }
  for (const sessionEpoch of [null, "1", 0, -1, 1.2, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    refused({ ...source, sessionEpoch });
  }
  for (const value of [null, undefined, false, [], "session"]) refused(value, "no session");
});

test("F session snapshots preserve valid values and reject reconstructed identities", async (t) => {
  const source = record();
  const expected = { ...source };
  const resolved = accepted(source);
  source.actorId = randomUUID();
  source.sessionEpoch++;
  assert.deepEqual(resolved, expected);
  assert.ok(Object.isFrozen(resolved));
  assert.deepEqual(accepted(Object.freeze(expected)), expected);
  const end = { sessionEpoch: Number.MAX_SAFE_INTEGER, actorId: expected.actorId };
  assert.deepEqual(accepted(Object.assign(Object.create(null), end)), end);
  const pool = new pg.Pool();
  t.after(() => pool.end());
  const attempt = t.mock.method(pool, "connect", () => {
    throw new Error("unexpected connection");
  });
  await assert.rejects(
    withActor(pool, { ...resolved }, () => Promise.resolve(1)),
    (error) =>
      error instanceof ContextRefused && error.message === "identity not from resolveContext",
  );
  assert.equal(attempt.mock.callCount(), 0);
});
