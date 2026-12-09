import { test, describe, it } from "node:test";
test.skip("skipped", () => {});
it.only("focused", () => {});
describe.todo("later");
test("option skip", { skip: true }, () => {});
test("option todo", { todo: "write it" }, () => {});
test("context skip", (t) => {
  t.skip("not now");
});
