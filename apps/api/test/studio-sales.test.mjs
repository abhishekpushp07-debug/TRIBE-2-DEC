// VD-619.08, VD-619.09: without a supplier nobody can pay, the stand-in never runs on a public server, and real sales wait for a list.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { SALE_STEPS, salesOpen } from "@tribe/policy";
import { newAccount } from "../../../db/test/drama-lab.ts";
import { message, order, PAY, say } from "../../../db/test/pay-lab.ts";
import { api, onSale, plan, told } from "../../../db/test/sell-lab.ts";
import { startApi } from "../dist/test/harness.js";

test("VD-619.08 without the setting there is no way to pay, and with a public HOST the stand-in stops the start", async () => {
  const drama = await onSale();
  assert.deepEqual(told(await order(drama.id, await newAccount(), api)), [404, "NOT_FOUND"]);
  const closed = await say(message("paid", "x"), { at: api });
  assert.equal(closed.status, 404);
  const key = "k".repeat(40);
  const open = {
    DATABASE_URL: "postgresql://app_user:x@127.0.0.1:1/none",
    HOST: "0.0.0.0",
    TRUST_PROXY_HOPS: "1",
    ACCESS_TOKEN_KEYS: key,
    AUTH_PEPPER: key,
    SMS_PROVIDER: "test",
    REVIEW_PHONE: "+919000000001",
    REVIEW_CODE: "246810",
  };
  for (const [wrong, setting] of /** @type {const} */ ([
    [PAY, "PAY_PROVIDER"],
    [{ ...PAY, PAY_PROVIDER: "live" }, "PAY_PROVIDER"],
    [{ ...PAY, PAY_SECRET: "short", HOST: "127.0.0.1" }, "PAY_SECRET"],
  ])) {
    const server = await startApi({ ...open, ...wrong });
    assert.equal(server.proc.exitCode, 1, setting);
    assert.match(server.logs.join("\n"), new RegExp(`"error":"Invalid ${setting}"`, "u"));
    assert.equal(
      server.logs.some((line) => line.includes("listening")),
      false,
    );
  }
});

test("VD-619.09 the switch for real sales is one list: each step has a name, a state and who does it, and one open step keeps it off", async () => {
  /** @type {readonly import("@tribe/policy").SaleStep[]} */
  const steps = SALE_STEPS;
  assert.deepEqual(
    steps.map((s) => s.step),
    ["payment_account", "legal_seller", "tax_advice", "price_rules", "first_real_payment"],
  );
  const page = await readFile(new URL("../../../docs/ops/real-sales.md", import.meta.url), "utf8");
  for (const { name, who, state } of steps)
    assert.ok(page.includes(`| ${name} | ${who} | ${state} |`), `${name} stands in the list`);
  const done = steps.map((step) => ({ ...step, state: /** @type {const} */ ("done") }));
  assert.equal(salesOpen(done), true);
  for (const open of steps) {
    const one = done.map((s) =>
      s.step === open.step ? { ...s, state: /** @type {const} */ ("open") } : s,
    );
    assert.equal(salesOpen(one), false, open.name);
  }
  assert.equal(salesOpen(steps), false, "today");
  const { id } = await onSale();
  assert.equal((await plan(id)).body.sales_open, false, "a creator's plan alone sells nothing");
});
