import assert from "node:assert/strict";
import { test } from "node:test";
import { readContract } from "../../../scripts/contracts/model.ts";
import document from "../openapi.json" with { type: "json" };
import { clientsOf } from "./build.ts";
import { everyAnswer, expected } from "./calls.ts";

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
