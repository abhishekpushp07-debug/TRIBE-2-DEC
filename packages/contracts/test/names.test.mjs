// VD-124. The names of the types in both clients.
import assert from "node:assert/strict";
import test from "node:test";
import { nameTypes } from "../../../scripts/contracts/names.ts";

test("VD-124 a field called answer inside an answer has a type name of its own", () => {
  /** @type {import("../../../scripts/contracts/schema.ts").ObjectShape} */
  const answer = {
    kind: "object",
    fields: [
      {
        name: "answer",
        required: true,
        note: "",
        shape: { kind: "enum", side: "answer", values: ["available", "invalid"] },
      },
    ],
  };
  /** @type {any} */
  const operation = { id: "askHandle", inputs: [], answer };
  const names = nameTypes([operation]).declared.map(({ name }) => name);
  assert.deepEqual(names, ["AskHandleAnswer", "AskHandleAnswerValue"]);
});
