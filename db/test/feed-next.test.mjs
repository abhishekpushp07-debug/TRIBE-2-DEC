// VD-409.03, VD-409.05 (plan 07): the drama page carries the whole order, so a phone asks nobody what comes next.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { FeedApp } from "./feed-app.ts";
import { ask, longer } from "./feed-member.ts";
import { force, plant } from "./feed-world.ts";
import { startApi } from "../../apps/api/dist/test/harness.js";
import { buildFeed } from "../../apps/worker/dist/src/feed/build.js";
import { nextEpisode } from "../../packages/policy/dist/next.js";

const app = await FeedApp.open("feed_next", startApi, buildFeed);
after(() => app.close());

test("VD-409.03 every released number is in the order, a held or draft one is only a gap, and the next date stands beside it", async () => {
  const [drama = ""] = await plant(app.s, [{ channel: app.channel(0) }]);
  await longer(app.s, [drama], 8);
  await app.s.seed("update app.episodes set held = true where drama_id = $1 and number = 3", [
    drama,
  ]);
  await force(app.s, "update app.episodes set season = 2 where drama_id = $1 and number > 6", [
    drama,
  ]);
  await force(
    app.s,
    `insert into app.episodes (drama_id, owner_id, number, title, state, release_at)
     select id, owner_id, 9, 'Secret end', 'scheduled', '2030-01-01T10:00:00Z'::timestamptz from app.dramas where id = $1
     union all select id, owner_id, 10, 'Secret plan', 'draft', null from app.dramas where id = $1`,
    [drama],
  );
  const { body, text } = await ask(app, `GET /api/v1/public/dramas/${drama}`);
  assert.deepEqual(body.order, {
    free: 5,
    released: [
      [1, 2],
      [4, 8],
    ],
    seasons: [
      [1, 1],
      [2, 7],
    ],
    next_at: "2030-01-01T10:00:00.000Z",
  });
  const hidden = await app.s.seed(
    "select id from app.episodes where drama_id = $1 and number in (3, 9, 10)",
    [drama],
  );
  assert.ok(
    hidden.length === 3 && !text.includes("Secret") && hidden.every(({ id }) => !text.includes(id)),
  );
  assert.deepEqual(nextEpisode(body.order, 2, []), { kind: "play", number: 4, away: [3] });
});

test("VD-409.05 the order of 500 episodes in 10 seasons with 20 gaps fits in 4 KB", async (t) => {
  const [drama = ""] = await plant(app.s, [{ channel: app.channel(1) }]);
  await longer(app.s, [drama], 500);
  await force(app.s, "update app.episodes set season = 1 + (number - 1) / 50 where drama_id = $1", [
    drama,
  ]);
  await app.s.seed(
    "update app.episodes set held = true where drama_id = $1 and number % 24 = 7 and number < 487",
    [drama],
  );
  const before = app.line.sent("app.");
  const { body } = await ask(app, `GET /api/v1/public/dramas/${drama}`);
  assert.equal(app.line.sent("app.") - before, 1, "one query");
  const size = JSON.stringify(body.order).length;
  assert.equal(body.order.released.length, 21);
  assert.equal(body.order.seasons.length, 10);
  assert.ok(size < 4096);
  assert.deepEqual(nextEpisode(body.order, 499, "all"), { kind: "play", number: 500, away: [] });
  t.diagnostic(`${size} bytes`);
});
