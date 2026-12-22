// VD-303.05: every pass carries a number of its own inside the signed part, and the number says nothing about its holder.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { test } from "node:test";
import { dramaA, granted, number, pass, sites } from "../../../db/test/play-lab.ts";
import { get } from "../../../db/test/edge-lab.ts";
import { policyOf } from "../../../db/test/pass-phone.ts";
import { read, rowOf } from "../../../db/test/drama-lab.ts";

/** @typedef {import("../../../db/test/edge-lab.ts").Signed} Signed */
const PEOPLE = 5; // at each supplier
const EACH = 100;
/** @type {{ name: string, who: any, passes: Signed[] }[]} */
const holders = [];
for (const [name, site] of Object.entries(sites))
  for (let i = 0; i < PEOPLE; i++) {
    const { who } = await granted(site, dramaA.id);
    const asked = Array.from({ length: EACH }, () => pass(site.api, dramaA.id, who).then(read));
    holders.push({ name, who, passes: (await Promise.all(asked)).map((r) => r.passes[0]) });
  }
const numberOf = (/** @type {Signed} */ signed) => String(number(signed));
const all = holders.flatMap((h) => h.passes);

test("VD-303.05 of 1,000 passes each opens its drama, and none of them with its number changed, dropped or swapped", async () => {
  assert.equal(all.length, 1000);
  const path = `${String(dramaA.episodes[5].package)}/360/000.m4s`;
  const opened = { good: 0, changed: 0, dropped: 0, swapped: 0 };
  /** @type {(signed: Signed, change: (text: string) => string) => Promise<number>} */
  const opens = async ({ base, query }, change) =>
    Number((await get({ base: change(base), query: change(query) }, path)).status === 200);
  for (const { passes } of holders)
    for (const [i, one] of passes.entries()) {
      const own = numberOf(one);
      const next = numberOf(passes[(i + 1) % EACH] ?? one);
      opened.good += await opens(one, (text) => text);
      const other = randomBytes(8).toString("hex");
      opened.changed += await opens(one, (text) => text.replace(own, other));
      opened.dropped += await opens(one, (text) => text.replace(/&?v=[0-9a-f]{16}/u, ""));
      opened.swapped += await opens(one, (text) => text.replace(own, next));
    }
  assert.deepEqual(opened, { good: 1000, changed: 0, dropped: 0, swapped: 0 });
});

test("VD-303.05 no two passes have one number, and neither the number nor the address names the account", async () => {
  assert.equal(new Set(all.map(numberOf)).size, all.length);
  for (const { name, who, passes } of holders) {
    // Every bit of the number is 1 in some passes of one account and 0 in others: no part of it stays.
    const bits = passes.map((one) => BigInt(`0x${numberOf(one)}`));
    for (let bit = 0n; bit < 64n; bit++) {
      const ones = bits.filter((value) => ((value >> bit) & 1n) === 1n).length;
      assert.ok(ones > 15 && ones < 85, `${name}: bit ${bit} is set in ${ones} of ${EACH}`);
    }
    const { id: session } = await rowOf("select id from app.sessions where account_id = $1", [
      who.id,
    ]);
    const policies = passes.map((one) => policyOf(one)?.text ?? "");
    const drama = String(dramaA.id);
    assert.equal(
      policies.every((text) => text.includes(drama)),
      name === "cloudfront",
      "read well",
    );
    const said = JSON.stringify([passes, policies]).toLowerCase();
    for (const id of [who.id, session].map(String))
      for (const form of [id, id.replaceAll("-", ""), Buffer.from(id).toString("base64url")])
        assert.ok(!said.includes(form.toLowerCase()), name);
    assert.ok(!said.includes(String(who.token).toLowerCase()), name);
  }
});
