import assert from "node:assert/strict";
import { hash } from "node:crypto";
import { test } from "node:test";
import { fingerprint } from "../../apps/api/src/receipts/fingerprint.ts";

/** @param {unknown} body */
function reject(body) {
  assert.throws(() => fingerprint(body), {
    name: "TypeError",
    message: "Expected a JSON body with at most 64 nested containers",
  });
}

test("D canonical JSON sorts nested keys and preserves array order", () => {
  const body = { z: [{ b: false, a: null }, "हिन्दी"], 2: -0, 10: 1.25 };
  const expected = hash("sha256", '{"10":1.25,"2":0,"z":[{"a":null,"b":false},"हिन्दी"]}');
  assert.equal(fingerprint(body), expected);
  assert.equal(fingerprint({ 10: 1.25, 2: 0, z: [{ a: null, b: false }, "हिन्दी"] }), expected);
  assert.notEqual(fingerprint([1, 2]), fingerprint([2, 1]));
  assert.notEqual(fingerprint({ x: "1" }), fingerprint({ x: 1 }));
  assert.notEqual(fingerprint({ 'a":1,"b': 2 }), fingerprint({ a: 1, b: 2 }));
  assert.equal(fingerprint("line\nbreak"), hash("sha256", '"line\\nbreak"'));
});

test("D non-JSON values and executable properties cannot become accepted input", () => {
  const callback = () => assert.fail("body code executed");
  const sparse = [1];
  sparse.length = 2;
  for (const body of [
    undefined,
    NaN,
    Infinity,
    -Infinity,
    2n,
    Symbol("x"),
    callback,
    sparse,
    [undefined],
    { x: undefined },
    { toJSON: callback },
    new Map(),
    { [Symbol("k")]: true },
    Object.defineProperty({}, "x", { enumerable: true, get: callback }),
    Object.assign([1], { other: 1 }),
  ])
    reject(body);
});

test("D repeated references work but cycles and nesting beyond 64 fail", () => {
  const part = { x: 1 };
  assert.equal(fingerprint([part, part]), hash("sha256", '[{"x":1},{"x":1}]'));
  const circular = {};
  Object.defineProperty(circular, "self", { enumerable: true, value: circular });
  reject(circular);
  /** @type {unknown} */
  let value = null;
  for (let i = 0; i < 64; i++) value = [value];
  assert.doesNotThrow(() => fingerprint(value));
  reject({ value });
});

test("D proxies are rejected before any trap runs", () => {
  const trap = () => assert.fail("Proxy trap executed");
  const handler = {
    ownKeys: trap,
    getOwnPropertyDescriptor: trap,
    getPrototypeOf: trap,
    get: trap,
  };
  reject(new Proxy({ x: 1 }, handler));
  reject({ items: [new Proxy([], handler)] });
  reject(new Proxy({ x: 1 }, {}));
  const { proxy, revoke } = Proxy.revocable([], handler);
  revoke();
  reject(proxy);
});
