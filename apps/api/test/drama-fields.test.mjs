// VD-501.10 from the phone to the numbers: each rare field and signal of a play comes out of the count job as it was sent.
import assert from "node:assert/strict";
import { test } from "node:test";
import { beacon, send, ticket } from "../../../db/test/beacon-lab.ts";
import { countNow, counts, days, ep, now, shareCode } from "../../../db/test/roll-lab.ts";
import { read, uuid } from "../../../db/test/drama-lab.ts";

const KINDS = ["wall_seen", "wall_tapped", "tell_me", "card_seen", "card_tapped"];

test("wall seen and tapped, the wish to be told, the share link, the cover, the end card seen and tapped: each is counted as it was sent", async () => {
  const share = await shareCode();
  const signals = KINDS.map((kind) => ({
    id: uuid(),
    kind,
    drama: now.drama.id,
    episode: ep(6),
    at: Date.now(),
  }));
  const play = beacon({
    episode: ep(1),
    share,
    cover: 3,
    first: "share",
    source: "share",
    surprise: "1",
  });
  const full = await read(await send(ticket(), [play], { signals }));
  assert.deepEqual(
    [full.accepted, full.dropped, full.reasons],
    [6, 0, { field: 1 }],
    "the unknown field is dropped and counted",
  );
  const old = await send(ticket(), [beacon({ episode: ep(1) })]);
  assert.deepEqual(
    [old.status, (await read(old)).accepted],
    [200, 1],
    "an app that knows none of them",
  );
  await countNow();
  for (const kind of KINDS) assert.deepEqual(await counts(kind), [["", 1, 1]], kind);
  assert.deepEqual(await counts("share"), [[share, 1, 1]]);
  assert.deepEqual(await counts("cover"), [["3", 1, 1]]);
  assert.deepEqual(await counts("first"), [
    ["feed", 1, 1],
    ["share", 1, 1],
  ]);
  const [day] = await days();
  assert.deepEqual([day.starts, day.sources], [2, { feed: 1, share: 1 }]);
});
