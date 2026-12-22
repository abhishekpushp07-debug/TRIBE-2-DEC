// VD-511.08: whoever asks, every address that has to do with follows gives a number and never a person, also when there is one.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { publicCounts } from "../../../db/test/numbers-lab.ts";
import { at, World } from "../../../db/test/social-world.ts";
import { OPERATIONS } from "../dist/src/openapi.js";

/** @type {World} */
let w;
before(async () => {
  w = await World.open("followersprivate", "app.marks");
});
after(async () => {
  await w.close();
});

/** Every address of the contract that has to do with follows, for this drama and its channel. What changes a follow comes last, so
 * that the reads before see the one follower alone. @param {import("../../../db/test/social-world.ts").Drama} drama */
function addresses({ id, channel }) {
  const about = OPERATIONS.filter((one) => /follow/iu.test(JSON.stringify(one)));
  assert.ok(about.length >= 9, "the contract names them");
  return about
    .toSorted((a, b) => Number(a.method !== "get") - Number(b.method !== "get"))
    .flatMap(({ method, path }) =>
      [id, channel].map((target) => {
        const route = path.replace("{id}", target).replace("{mark}", "follow");
        return `${method.toUpperCase()} ${route}?ids=${id},${channel}&q=Secret%20title`;
      }),
    );
}

test("VD-511.08 owner, stranger and guest call every follow address and read the tables: a number, and nobody's id", async () => {
  const [owner, stranger, fan] = [await w.named(), await w.named(), await w.named()];
  const drama = await w.drama(owner);
  for (const path of [`dramas/${drama.id}`, `channels/${drama.channel}`])
    assert.equal((await w.call(`PUT /api/v1/me/${path}/follow`, fan)).status, 200);
  const secrets = [fan.id, fan.session, fan.channel, fan.handle, `Viewer ${fan.handle}`];
  for (const route of addresses(drama))
    for (const reader of [owner, stranger, null]) {
      const answer = await w.call(route, reader);
      assert.ok([200, 400, 401, 404].includes(answer.status), `${route} ${answer.status}`);
      const told = secrets.filter((secret) => answer.text.includes(secret));
      assert.deepEqual(told, [], `${route} names the follower`);
    }

  for (const other of [owner, stranger])
    await w.call(`DELETE /api/v1/me/channels/${drama.channel}/follow`, other);
  const [card = null] = await publicCounts(w, [drama.channel]);
  assert.equal(at(card, "follows"), 1, "one follower is the number 1");
  for (const reader of [owner, stranger]) {
    const rows = "select account_id from app.marks where target_id = any ($1)";
    assert.deepEqual(await w.as(reader, rows, [[drama.id, drama.channel]]), []);
    const others = "select 1 from app.sessions where account_id = $1";
    assert.deepEqual(await w.as(reader, others, [fan.id]), []);
    for (const table of ["count_deltas", "left_out"])
      await assert.rejects(w.as(reader, `select 1 from app.${table}`), { code: "42501" }, table);
    const numbers = "select n from app.target_counts where target_id = $1 and metric = 'follows'";
    assert.deepEqual(await w.as(reader, numbers, [drama.channel]), [{ n: "1" }]);
  }
});
