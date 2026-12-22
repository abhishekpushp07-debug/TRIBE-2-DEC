// VD-118.08 (plan 07): a drama's card, its page, the search, the preview of a link and the filter for complete dramas say the same
// about it within a minute of a change, and the mark costs none of them a statement.
import assert from "node:assert/strict";
import { setTimeout as sleep } from "node:timers/promises";
import { after, test } from "node:test";
import { isDeepStrictEqual } from "node:util";
import { creator, openApi, released, slots } from "../../../db/test/drama-api.ts";
import { only } from "../../../db/test/drama.ts";
import { wire } from "../../../db/test/wire.ts";
import { startApi } from "../dist/test/harness.js";

/** @typedef {{ word: string, released: number, planned: number | null }} Mark */
/** @typedef {import("../../../db/test/drama.ts").Account} Account */
/** What the API sends to its database, counted. @type {Awaited<ReturnType<typeof wire>>} */
let line;
const { s, call, close } = await openApi("mark", async (env) => {
  line = await wire(String(env.DATABASE_URL), "app.drama_mark");
  return startApi({ ...env, DATABASE_URL: line.url });
});
after(async () => {
  await close();
  line.close();
});
const { account: as, handle } = await creator(s, call);

/** @param {string} id @param {object} body @param {Account} [who] */
async function edit(id, body, who = as) {
  const { revision } = (await call(`GET /api/v1/dramas/${id}`, { as: who })).body;
  return call(`PATCH /api/v1/dramas/${id}`, { as: who, match: revision, body });
}
/** @param {{ body: object }} answer @returns {unknown} */
const markIn = ({ body }) => ("mark" in body ? body.mark : null);
/** @param {string} id @param {string} state */
const platform = (id, state) =>
  s.asWorker("update app.episodes set state = $2 where drama_id = $1 and number = 6 returning id", [
    id,
    state,
  ]);

const PUBLIC = "/api/v1/public";
/** @typedef {{ id: string, share: string, move: import("../../../db/test/drama-api.ts").Move }} Shown */
/** What each place says about these dramas. @type {Record<string, (dramas: Shown[]) => Promise<unknown[]>>} */
const PLACES = {
  card: async (dramas) => listed(await call(`GET ${PUBLIC}/channels/${handle}`), dramas),
  page: (dramas) =>
    Promise.all(dramas.map(async ({ id }) => markIn(await call(`GET ${PUBLIC}/dramas/${id}`)))),
  search: async (dramas) => listed(await call(`GET ${PUBLIC}/search?q=rang`), dramas),
  preview: (dramas) =>
    Promise.all(dramas.map(async ({ share }) => markIn(await call(`GET ${PUBLIC}/s/${share}`)))),
};
/** @param {{ body: { dramas: { id: string }[] } }} answer @param {Shown[]} dramas */
const listed = ({ body }, dramas) =>
  dramas.map(({ id }) => {
    const card = body.dramas.find((one) => one.id === id);
    return card && markIn({ body: card });
  });
/** The filter shows a drama exactly when its mark says complete. @param {Shown[]} dramas @param {Mark} mark */
async function filtered(dramas, mark) {
  const found = (await call(`GET ${PUBLIC}/search?q=rang&complete=1`)).body.dramas.map(
    (one) => one.id,
  );
  return dramas.filter(({ id }) => found.includes(id) === (mark.word === "complete")).length;
}
/** The seconds the edge and a phone may still show the answer of before. @param {string} path */
async function kept(path) {
  const rule = (await call(`GET ${PUBLIC}/${path}`)).headers.get("cache-control") ?? "";
  const seconds = [...rule.matchAll(/(?:max-age|s-maxage|revalidate)=(\d+)/gu)].map(([, n]) =>
    Number(n),
  );
  assert.equal(seconds.length, 3, rule);
  return seconds.reduce((sum, n) => sum + n, 0);
}

/** One after another for every drama: what changes its mark, and the mark that is true then. @type {[string, (d: Shown) => Promise<unknown>, Mark][]} */
const CHANGES = [
  [
    "one hidden",
    ({ move }) => move("episodes/hide", { from: 7 }),
    { word: "running", released: 6, planned: 7 },
  ],
  [
    "shown again",
    ({ move }) => move("episodes/show", { from: 7 }),
    { word: "complete", released: 7, planned: 7 },
  ],
  [
    "not complete",
    ({ id }) => edit(id, { completed: false }),
    { word: "running", released: 7, planned: 7 },
  ],
  [
    "complete",
    ({ id }) => edit(id, { completed: true }),
    { word: "complete", released: 7, planned: 7 },
  ],
  [
    "a season more",
    ({ id }) => edit(id, { planned_episodes: 14 }),
    { word: "running", released: 7, planned: 14 },
  ],
  [
    "no more",
    ({ id }) => edit(id, { planned_episodes: 7, completed: true }),
    { word: "complete", released: 7, planned: 7 },
  ],
  [
    "one removed",
    ({ id }) => platform(id, "removed"),
    { word: "running", released: 6, planned: 7 },
  ],
  [
    "given back",
    ({ id }) => platform(id, "published"),
    { word: "complete", released: 7, planned: 7 },
  ],
  [
    "quiet for 30 days",
    async ({ id }) => {
      await edit(id, { completed: false });
      await s.asWorker("update app.dramas set pause_at = now() where id = $1 returning id", [id]);
    },
    { word: "paused", released: 7, planned: 7 },
  ],
  [
    "a date for the next",
    ({ move }) =>
      move("episodes/schedule", {
        from: 8,
        release_at: new Date(Date.now() + 864e5).toISOString(),
      }),
    { word: "running", released: 7, planned: 7 },
  ],
];

/** How many of the five places say the mark for how many of the dramas. @param {Shown[]} dramas @param {Mark} mark */
async function equal(dramas, mark) {
  const said = await Promise.all(Object.values(PLACES).map((place) => place(dramas)));
  const right = said.flat().filter((one) => isDeepStrictEqual(one, mark)).length;
  return right + (await filtered(dramas, mark));
}

/** A drama of eight slots with seven out, all it was planned to have. A list shows none without a cover. @param {Account} who @returns {Promise<Shown>} */
async function whole(who) {
  const { id, move } = await released(s, call, [who, 7]);
  await slots(call, who, [id, 1]);
  await s.ready(id);
  await s.seed(
    `with m as (insert into app.media_assets (owner_id, drama_id, kind, bytes, checksums, object_key, state, sha256, package, digest, manifest)
       values ($1, $2, 'cover', 1, '{x}', gen_random_uuid()::text, 'ready', repeat('a', 64), replace(gen_random_uuid()::text, '-', ''), repeat('b', 64), '{"v":1}') returning id)
     update app.dramas set cover_id = m.id from m where dramas.id = $2`,
    [who.id, id],
  );
  await edit(id, { planned_episodes: 7, completed: true }, who);
  const code = "select code from app.share_codes where drama_id = $1 and episode_id is null";
  return { id, move, share: only(await s.seed(code, [id])).code };
}

test("VD-118.08 a hundred changes of a mark in five places: 500 of 500 equal within 60 s", async (t) => {
  /** @type {Shown[]} */
  const dramas = [];
  for (let i = 0; i < 10; i += 1) dramas.push(await whole(as));
  const { id, share } = await whole(as);
  const paths = [`channels/${handle}`, `dramas/${id}`, "search?q=rang", `s/${share}`];
  const cached = Math.max(...(await Promise.all(paths.map(kept))));
  let [pairs, slowest] = [0, 0];
  for (const [name, change, mark] of CHANGES) {
    const start = performance.now();
    await Promise.all(dramas.map(change));
    while ((await equal(dramas, mark)) < 50) {
      assert.ok(performance.now() - start < 9000, `${name}: not every place has heard`);
      await sleep(100);
    }
    slowest = Math.max(slowest, (performance.now() - start) / 1000);
    pairs += 50;
  }
  t.diagnostic(
    `${pairs} of 500 equal; the last ${slowest.toFixed(1)} s after its change, and ${cached} s in a cache`,
  );
  assert.equal(pairs, 500);
  assert.ok(slowest + cached < 60, `${slowest + cached} s`);
});

test("VD-118.08 the mark travels inside the page: every answer is still one statement", async () => {
  const other = await creator(s, call); // nobody has asked for a page of theirs, so each is read now
  const { share, id } = await whole(other.account);
  for (const path of [`dramas/${id}`, `s/${share}`, `channels/${other.handle}`]) {
    const before = [line.sent("app.dramas"), line.sent("app.drama_mark")];
    assert.ok((await call(`GET ${PUBLIC}/${path}`)).text.includes('"mark":{"word"'), path);
    const sent = [line.sent("app.dramas"), line.sent("app.drama_mark")];
    assert.deepEqual(
      sent,
      [1, 1].map((n, i) => n + Number(before[i])),
      path,
    );
  }
});
