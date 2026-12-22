// VD-617.03 beside VD-501.07: what a viewer claims over the sixty minutes of an hour counts neither in the day numbers nor in the
// numbers since the release.
import assert from "node:assert/strict";
import { test } from "node:test";
import { creator, ep, event, now, plays, rollAll, rollOnce } from "../../../db/test/roll-lab.ts";
import { admin, newDrama, rowOf, uuid } from "../../../db/test/drama-lab.ts";

const MINUTE = 60_000;
const SUMS =
  "sum(starts)::int as starts, sum(views)::int as views, sum(played_ms)::float8 / 60000 as minutes, sum(finishes)::int as finishes";
/** The numbers of the drama of this test by day, and since the release: of itself and of its episodes. */
async function counted() {
  const { id } = now.drama;
  const since = `select ${SUMS} from app.age_counts where drama_id = $1 and subject_id`;
  return {
    days: await rowOf(`select ${SUMS} from app.episode_days where drama_id = $1`, [id]),
    drama: await rowOf(`${since} = drama_id`, [id]),
    episodes: await rowOf(`${since} <> drama_id`, [id]),
  };
}

test("VD-617.03 an hour with 91 claimed minutes counts sixty since the release too: in many steps, and sent again", async () => {
  now.drama = await newDrama(creator.id, { released: 10, durationMs: 15 * MINUTE });
  const { ms } = await rowOf(
    "select (extract(epoch from now() - date_trunc('hour', now() + interval '30 minutes') + interval '90 minutes') * 1000)::float8 as ms",
  );
  const viewer = uuid();
  const claims = Array.from({ length: 13 }, (_, i) => ({
    id: uuid(),
    viewer,
    play: ++plays.last,
    episode: ep(1 + (i % 10)),
    outcome: "finished",
    watched: 7 * MINUTE,
    played: 14 * MINUTE,
    watchedAgo: Number(ms) - (2 + i * 4) * MINUTE,
  }));
  for (const claim of claims) await event({ ...claim, ago: claim.watchedAgo });
  await admin.query("update app.watch_rolls set done_to = now() - interval '3 hours'");
  let more = true;
  while (more) {
    await admin.query("update app.watch_rolls set span_s = 300"); // five minutes a step cut the hour into pieces
    more = await rollOnce();
  }
  // Eight records of 7 minutes, 4 minutes of the ninth and nothing of the last four; the picture runs at twice the speed.
  const right = { starts: 13, views: 9, minutes: 120, finishes: 13 };
  const all = { days: right, drama: right, episodes: right };
  assert.deepEqual(await counted(), all);
  for (const claim of claims) await event({ ...claim, ago: 5 * MINUTE });
  await rollAll();
  assert.deepEqual(await counted(), all, "a resend adds nothing");
});
