// VD-118 (plan 07): the plans of the public pages on a large catalogue. 1,000 dramas of 40 episodes by default, where
// reading the two small tables whole is the right plan. The plan line asks for SCALE_DRAMAS=100000, where no table may be
// read whole; that size has not been run yet.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { loadavg } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { Stage, only } from "../../../db/test/drama.ts";

const DRAMAS = Number(process.env.SCALE_DRAMAS ?? 1000);
const SMALL = DRAMAS < 100_000 ? ["channels", "dramas"] : [];
/** @type {Stage} */
let s;
/** @type {typeof import("../dist/src/drama/catalogue/pages.js")} */
let pages;
before(async () => {
  s = await Stage.open("scale");
  const file = join(import.meta.dirname, "../dist/src/drama/catalogue/pages.js");
  assert.equal(existsSync(file), true, "the public pages exist");
  pages = await import("../dist/src/drama/catalogue/pages.js");
  await fill();
});
after(() => s.close());

/** One channel to ten dramas, the oldest of them hidden; every episode released with a finished video. Triggers are off, so
 * codes and departures are added here. */
async function fill() {
  await s.seed("set session_replication_role = replica");
  await s.seed("set synchronous_commit = off");
  await s.seed("set work_mem = '256MB'");
  const channels = `generate_series(1, ${DRAMAS / 10}::int) c`;
  for (const sql of [
    `insert into app.accounts (issuer, subject) select 'https://issuer.test', 's' || c from ${channels}`,
    `insert into app.channels (owner_id, name) select id, 'C' from app.accounts`,
    `insert into app.handles (handle, channel_id) select 'c' || regexp_replace(translate((row_number() over (order by id))::text,
       '0123456789', 'abcdefghij'), '(.)', '\\1x', 'g'), id from app.channels -- no two look the same`,
    `insert into app.dramas (channel_id, owner_id, title, language, genres, rating, ai_made, state, published_at)
     select id, owner_id, 'D', 'hi', '{family}', 'U', false, case n when 10 then 'hidden' else 'published' end, now() - n * interval '1 hour'
     from app.channels, generate_series(1, 10) n`,
    `insert into app.episodes (drama_id, owner_id, number, state, published_at, media_id)
     select id, owner_id, n, 'published', now(), uuidv7() from app.dramas, generate_series(1, 40) n`,
    `insert into app.media_assets (id, owner_id, drama_id, episode_id, kind, bytes, checksums, object_key, state, sha256,
       duration_ms, package, digest, manifest)
     select media_id, owner_id, drama_id, id, 'episode', 1, '{x}', id::text, 'ready', repeat('a', 64), 90000,
       replace(gen_random_uuid()::text, '-', ''), repeat('b', 64), '{"card":"card.jpg"}' from app.episodes`,
    `insert into app.share_codes (drama_id, episode_id) select id, null from app.dramas
     union all select drama_id, id from app.episodes`,
    `insert into app.departures (id, drama_id, reason) select id, id, 'unavailable' from app.dramas where state = 'hidden'
     union all select e.id, d.id, 'unavailable' from app.dramas d join app.episodes e on e.drama_id = d.id where d.state = 'hidden'`,
    "vacuum analyze",
  ])
    await s.seed(sql);
  await s.seed("set session_replication_role = origin");
}

/** @typedef {{ "Node Type": string, "Relation Name"?: string, Plans?: Node[] }} Node */
/** @param {Node} node @returns {string[]} */
const scans = (node) => [
  ...(node["Node Type"] === "Seq Scan" ? [String(node["Relation Name"])] : []),
  ...(node.Plans ?? []).flatMap(scans),
];
/** Runs a page's own statement as a guest and reads its plan. @param {string} sql @param {unknown[]} values */
async function explain(sql, values) {
  const client = await s.api.connect();
  try {
    /** @type {{ rows: { "QUERY PLAN": [{ Plan: Node, "Execution Time": number, "Planning Time": number }] }[] }} */
    const found = await client.query(`explain (analyze, format json) ${sql}`, values);
    const [plan] = only(found.rows)["QUERY PLAN"];
    return { scans: scans(plan.Plan), ms: plan["Execution Time"], planning: plan["Planning Time"] };
  } finally {
    client.release();
  }
}

/** A drama in this state and the code of one of its episodes. @param {string} state */
const one = async (state) =>
  only(
    await s.seed(
      `select d.id, c.code from app.dramas d join app.share_codes c on c.drama_id = d.id and c.episode_id is not null
       where d.state = $1 order by d.id offset 77 limit 1`,
      [state],
    ),
  );

test("no public page reads a table from end to end", async (t) => {
  const [shown, away] = [await one("published"), await one("hidden")];
  for (const [name, sql, values] of /** @type {const} */ ([
    ["drama", pages.DRAMA, [shown.id, 0]],
    ["episodes", pages.EPISODES, [shown.id, 20]],
    ["channel", pages.CHANNEL, ["chx", null, null]],
    ["share", pages.SHARE, [shown.code]],
    ["drama away", pages.DRAMA, [away.id, 0]],
    ["its reason", pages.AWAY, [away.id]],
    ["share away", pages.SHARE, [away.code]],
    ["its reason by code", pages.AWAY_CODE, [away.code]],
  ])) {
    await explain(sql, [...values]);
    const plan = await explain(sql, [...values]);
    t.diagnostic(
      `${name}: ${plan.ms.toFixed(1)} ms + ${plan.planning.toFixed(1)} ms planning, ${DRAMAS} dramas, load ${loadavg().join(" ")}`,
    );
    assert.deepEqual(
      plan.scans.filter((table) => !SMALL.includes(table)),
      [],
      name,
    );
    assert.ok(plan.ms < 50, name);
  }
});

test("a drama of 100 episodes, measured", async (t) => {
  const { id } = await one("published");
  await s.seed("set session_replication_role = replica");
  await s.seed(
    `insert into app.episodes (drama_id, owner_id, number, state, published_at)
     select id, owner_id, n, 'published', now() from app.dramas, generate_series(41, 100) n where id = $1`,
    [id],
  );
  const times = [];
  for (let i = 0; i < 21; i += 1) times.push((await explain(pages.DRAMA, [id, 0])).ms);
  const median = times.toSorted((a, b) => a - b)[10] ?? 0;
  t.diagnostic(
    `the page's one statement: median ${median.toFixed(1)} ms, load ${loadavg().join(" ")}`,
  );
  assert.ok(median < 20);
});
