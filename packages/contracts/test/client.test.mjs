import assert from "node:assert/strict";
import { test } from "node:test";
import { readContract } from "../../../scripts/contracts/model.ts";
import document from "../openapi.json" with { type: "json" };
import { clientsOf } from "./build.ts";
import { everyAnswer, expected, reply } from "./calls.ts";

const operations = readContract(document);
const client = await clientsOf(document);

test("VD-124.01 the Kotlin client of the whole contract compiles with every warning as an error", () => {
  assert.equal(client.said, "");
});

test("VD-124.01 every operation sends what the contract asks for and reads every answer it allows", async () => {
  const cases = operations.flatMap((operation) =>
    [...everyAnswer(operation)].map((one) => ({ ...one, wanted: expected(operation, one) })),
  );
  const outcomes = await client.play(cases);
  assert.equal(outcomes.length, cases.length);
  for (const [i, { answer, wanted, call }] of cases.entries()) {
    const outcome = outcomes[i] ?? assert.fail(call);
    assert.deepEqual(outcome.answer, { value: answer }, call);
    assert.deepEqual(outcome.sent, [wanted], call);
    assert.deepEqual(outcome.waits, [], call);
  }
});

test("a time that the server names ends the call at once and is handed on; without one the call is sent again", async () => {
  const get = operations.find((one) => one.method === "GET") ?? assert.fail("no question");
  const [asked = assert.fail("no answer")] = everyAnswer(get);
  const busy = { code: "DB_UNAVAILABLE", status: 503 };
  const full = [reply(503, busy, "40"), ...asked.replies];
  const cut = [reply(503, busy), reply(503, busy), ...asked.replies];
  const [named, unnamed] = await client.play([
    { ...asked, replies: full },
    { ...asked, replies: cut },
  ]);
  assert.deepEqual(named?.answer.problem, busy);
  assert.equal(named.answer.retryAfter, 40);
  assert.deepEqual(named.waits, []);
  assert.equal(named.sent.length, 1);
  assert.deepEqual(unnamed?.answer, { value: asked.answer });
  assert.deepEqual(unnamed.waits, [1000, 2000]);
});

test("a session without a network for its first token ends the call as every other call without a network", async () => {
  const signed =
    operations.find((one) => one.session === "always") ?? assert.fail("no signed call");
  const [asked = assert.fail("no answer")] = everyAnswer(signed);
  /** @type {import("./calls.ts").Outcome[]} */
  let outcomes = [];
  await assert.doesNotReject(async () => {
    outcomes = await client.play([{ ...asked, noToken: true }]);
  });
  assert.deepEqual(outcomes[0]?.answer, { mayBeDone: false });
  assert.deepEqual(outcomes[0].sent, []);
});
