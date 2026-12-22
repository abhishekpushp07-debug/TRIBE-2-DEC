// VD-708.11: a strike stops uploads on every process of the API at once, and only those of its own channel.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { front } from "../../../packages/store/dist/test/front.js";
import { Desk } from "../../../db/test/safety-acts.ts";
import { served } from "../../../db/test/safety-api.ts";
import { owned } from "../../../db/test/safety-kit.ts";
import { inWaves } from "../dist/test/studio.js";

const door = await front();
const world = await served("striketwins", { ...door.env, RATE_LIMIT_PER_MIN: "100000" });
const { db, call } = world;
after(async () => {
  await world.close();
  door.close();
});

test("a hundred channels get a strike: their next upload is refused by both processes, the others go on", async () => {
  // One person takes away twenty dramas an hour (VD-704.07), so five of them do this.
  const desks = await inWaves(Array.from({ length: 5 }), () => Desk.open(world));
  const doors = [call, (await world.twin()).call];
  const made = await inWaves(Array.from({ length: 120 }), () => owned(db));
  const [struck, others] = [made.slice(0, 100), made.slice(100)];
  const waiting = [...struck];
  /** The answers of both processes to one upload of each channel, counted. @param {typeof made} channels */
  const tried = async (channels) => {
    const tries = channels.flatMap((c) => doors.map((d) => ({ ...c, door: d })));
    const files = [{ kind: "trailer", type: "video/mp4", bytes: 9 }];
    const all = await inWaves(tries, async ({ d, owner, door: through }) => {
      const { status, body } = await through(`POST /dramas/${d.id}/uploads`, { files }, owner);
      return `${status} ${String(body.code)}`;
    });
    return Object.fromEntries(
      [...new Set(all)].map((word) => [word, all.filter((x) => x === word).length]),
    );
  };
  assert.deepEqual(await tried(made), { "201 undefined": 240 });
  const warned = `insert into app.strikes (account_id, about, rule, day, level, by_id, ends_at)
    select unnest($1::uuid[]), gen_random_uuid(), 'spam', current_date - 1, 'warning', $2, now() + interval '89 days'`;
  await db.admin(warned, [struck.map((c) => c.owner.id), (await db.staff("reviewer")).id]);
  await inWaves(desks, async (desk) => {
    for (const { d } of waiting.splice(0, 20)) await desk.struck(d, ["hate"]);
  });
  assert.deepEqual(await tried(struck), { "403 CHANNEL_PAUSED": 200 });
  assert.deepEqual(await tried(others), { "201 undefined": 40 });
});
