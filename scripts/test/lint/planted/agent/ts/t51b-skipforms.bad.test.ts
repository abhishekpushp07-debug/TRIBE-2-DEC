import { test } from "node:test";
test("context todo", (t) => {
  t.todo("later");
});
test("subtest skip", async (t) => {
  await t.test("inner", { skip: true }, () => {});
});
const LATER = { todo: "write it" };
test("held options", LATER, () => {});
test("expect failure", { expectFailure: true }, () => {});
test.expectFailure("expect failure method", () => {});
