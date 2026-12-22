// VD-312.06: what a card says about its video, against the files that the media line really stored.
import assert from "node:assert/strict";
import { access, readdir, stat } from "node:fs/promises";
import { test } from "node:test";
import { clip, openShop } from "../../apps/worker/dist/test/media/shop.js";
import * as dbs from "../testdb.mjs";
import { ask, boot, read } from "./drama-lab.ts";
import { upTo } from "./ticket-lab.ts";

let url = "";
const shop = await openShop("cards", {
  ...dbs,
  cloneDb: async (tag) => {
    const db = await dbs.cloneDb(tag);
    url = db.urls.app_user;
    return db;
  },
});
const api = await boot({ DATABASE_URL: url });

/** Pictures that move enough for the header of a size, 1.4 KB, to be far under 1% of it. */
const CLIPS = [
  { seconds: 5, heard: ["hi"] },
  { seconds: 6, sound: null, heard: [] },
  { seconds: 5.5, size: "540x960", heard: ["hi"] },
];
const KINDS = CLIPS.length;

/** The clips through the whole media line as episodes 1 to 3, then their finished files again as 4 to 20; 6 to 10 have captions. */
async function drama() {
  const packages = [];
  let first;
  for (const [i, { heard, ...about }] of CLIPS.entries()) {
    const file = await clip(`${shop.root}/${i}.mp4`, about);
    const s = await shop.put(file, first && { beside: { ...first, episode: null } });
    first ??= s;
    assert.equal(await shop.next(), "ready");
    const folder = `${shop.at}/p/${s.drama}/${String((await shop.row(s)).package)}`;
    packages.push({ folder, heard, seconds: about.seconds });
  }
  const id = String(first?.drama);
  await shop.admin.query(
    `with e as (insert into app.episodes (drama_id, owner_id, number) select id, owner_id, n from app.dramas, generate_series(${KINDS + 1}, 20) n where id = $1 returning *),
       m as (insert into app.media_assets (owner_id, drama_id, episode_id, kind, bytes, checksums, object_key, state, sha256, digest, package, duration_ms, manifest)
         select e.owner_id, e.drama_id, e.id, 'episode', 1, '{x}', 'm/' || e.id, 'ready', m.sha256, m.digest, replace(gen_random_uuid()::text, '-', ''), m.duration_ms,
           case when e.number between 6 and 10 then m.manifest || '{"captions": ["hi", "en"]}' else m.manifest end
         from e join app.episodes o on o.drama_id = e.drama_id and o.number = (e.number - 1) % ${KINDS} + 1 join app.media_assets m on m.id = o.media_id returning id, episode_id)
     select count(*) from m`,
    [id],
  );
  await shop.admin.query(
    "update app.episodes e set media_id = m.id from app.media_assets m where m.episode_id = e.id and e.drama_id = $1 and e.media_id is null",
    [id],
  );
  for (const range of ["between 1 and 5", "> 5"])
    await shop.admin.query(
      `update app.episodes set state = 'published', published_at = now() where drama_id = $1 and number ${range}`,
      [id],
    );
  await shop.admin.query(
    "update app.dramas set state = 'published', published_at = now() where id = $1",
    [id],
  );
  return { id, packages };
}
/** Every byte stored for one size. @param {string} folder */
async function weight(folder) {
  const files = await Promise.all((await readdir(folder)).map((name) => stat(`${folder}/${name}`)));
  return files.reduce((sum, { size }) => sum + size, 0);
}

/** The sizes of a card and the picture of a free one, against the package. @param {any} card @param {string} folder */
async function compare({ sizes, duration_ms, free, poster }, folder) {
  const stored = (await readdir(folder)).filter((name) => /^\d+$/u.test(name)).map(Number);
  assert.ok(Array.isArray(sizes), "a card names its sizes");
  assert.deepEqual(
    sizes.map(({ w }) => w),
    stored.sort((a, b) => a - b),
    "every size of the package, the smallest first",
  );
  for (const { w, mb_minute } of sizes) {
    const real = (await weight([folder, w].join("/"))) / 1_000_000 / (duration_ms / 60_000);
    assert.ok(Math.abs(mb_minute / real - 1) < 0.01, [w, mb_minute, real].join(" "));
  }
  if (free === true) await access([folder, poster].join("/"));
  else assert.equal(poster, null);
}

test("VD-312.06 the cards of 20 episodes name the length, the sizes with the megabytes a minute that are stored, and only the languages that are there", async () => {
  const { id, packages } = await drama();
  const pages = await Promise.all(
    [0, 5, 10, 15].map((after) =>
      ask(api, `GET /api/v1/public/dramas/${id}/next?after=${after}`).then(read),
    ),
  );
  const cards = pages.flatMap((page) => page.episodes);
  assert.deepEqual(
    cards.map((card) => card.number),
    upTo(20).map((i) => i + 1),
  );
  for (const [i, card] of cards.entries()) {
    const { folder, heard, seconds } = packages[i % KINDS] ?? assert.fail();
    assert.ok(Math.abs(card.duration_ms - seconds * 1_000) <= 50);
    await compare(card, folder);
    assert.deepEqual(card.sound, heard);
    assert.deepEqual(card.captions, card.number > 5 && card.number <= 10 ? ["hi", "en"] : []);
  }
});
