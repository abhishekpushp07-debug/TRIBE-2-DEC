import { describe, it, test, type TestContext, type TestOptions } from "node:test";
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
test("function callback", async function (t) {
  t.skip();
});
const ROWS = [{ name: "row", skip: true }];
for (const row of ROWS) test(row.name, row, () => {});
test("as const", { concurrency: 1 } as const, () => {});
test("satisfies", { concurrency: 1 } satisfies TestOptions, () => {});
const later = (t: TestContext): void => {
  t.skip("later");
};
test("helper", (t) => {
  later(t);
});
it.todo("later");
test("logical", ROWS[0] ?? {}, () => {});
test("held, no callback", LATER);
const NO_DB = { skip: "no db" };
test(NO_DB, () => {});
const FOCUS = { only: true };
describe(FOCUS, () => {});
const XFAIL = { expectFailure: true };
test("subtest, options first", async (t) => {
  await t.test(XFAIL, () => {});
});
const SLOW = { timeout: 1000 };
test("spread", { ...SLOW }, () => {});
test("spread and key", { ...SLOW, concurrency: 1 }, () => {});
test("fourth argument", SLOW, () => {}, 0);
const CASES = { slow: { timeout: 1000 } };
test("member", CASES.slow, () => {});
const options = (): TestOptions => ({ timeout: 1000 });
test("call", options(), () => {});
