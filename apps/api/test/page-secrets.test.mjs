// VD-118.02 and VD-118.03 (plan 07): a locked card leads nowhere, and the page of a UA16 drama plays nothing. With a video edge
// configured, so the free episodes of the other dramas do play.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { sites } from "../../../db/test/play-lab.ts";
import { ask, newAccount, newDrama, read, rowsOf, wait } from "../../../db/test/drama-lab.ts";

/** @typedef {import("@tribe/fixtures").SeededDrama} Drama */
const maker = await newAccount();
const PUBLIC = "/api/v1/public/dramas";
/** @param {object} more @param {string} [details] what else is set on the drama @returns {Promise<Drama>} */
async function show(more, details = "title = title") {
  const drama = await newDrama(maker.id, more);
  await rowsOf(`update app.dramas set ${details} where id = $1`, [drama.id]);
  await rowsOf(
    `insert into app.handles (handle, channel_id) select 'maker_of_all', id from app.channels
     where owner_id = $1 on conflict do nothing`,
    [maker.id],
  );
  return drama;
}
/** @param {string} path @param {keyof typeof sites} [at] */
async function page(path, at = "cloudfront") {
  const answer = await ask(sites[at].api, `GET ${PUBLIC}/${path}`);
  assert.equal(answer.status, 200);
  const text = await answer.text();
  return { text, body: JSON.parse(text), rule: String(answer.headers.get("cache-control")) };
}

/** Every member name below a value. @param {unknown} value @returns {string[]} */
const names = (value) =>
  value instanceof Object
    ? Object.entries(value).flatMap(([name, inner]) => [name, ...names(inner)])
    : [];
const LEADS = /play|base|file|query|token|sign|policy|package|media|key|expires|url/iu;
/**
 * What a page says that leads to a locked file: a value of one anywhere in it, or a name of an address under a locked number.
 * @param {{ text: string, body: any }} page @param {{ free: number, secrets: string[] }} locked
 */
const leaks = ({ text, body }, { free, secrets }) => [
  ...secrets.filter((secret) => text.includes(secret)),
  ...body.episodes
    .filter((/** @type {any} */ e) => e.number > free)
    .flatMap((/** @type {unknown} */ e) => names(e))
    .filter((/** @type {string} */ name) => LEADS.test(name)),
];
/** The files behind the locked numbers of a drama, by every name they have. @param {Drama} drama @param {number} free */
async function secretsOf(drama, free) {
  const rows = await rowsOf(
    `select m.id, m.package, m.object_key from app.media_assets m
     join app.episodes e on e.id = m.episode_id where e.drama_id = $1 and e.number > $2`,
    [drama.id, free],
  );
  return rows.flatMap((/** @type {any} */ m) => [m.id, m.package, m.object_key].map(String));
}

test("VD-118.02 a hundred pages say nothing under a locked number that leads to a file, and a planted leak is found", async () => {
  let count = 0;
  for (let i = 0; i < 90; i += 1) {
    const [free, released] = [5 + (i % 4), i % 6 === 0 ? 60 : 10];
    const drama = await show({ released }, `free_episodes = ${free}`);
    const locked = { free, secrets: await secretsOf(drama, free) };
    assert.equal(locked.secrets.length, 3 * (released - free));
    const pages = [await page(drama.id, i % 2 === 0 ? "cloudfront" : "bunny")];
    if (released > 50) pages.push(await page(`${drama.id}/episodes?after=50`));
    for (const one of pages) assert.deepEqual(leaks(one, locked), [], `page ${count}`);
    count += pages.length;
    const plays = pages[0]?.body.episodes.filter((/** @type {any} */ e) => e.play?.base);
    assert.equal(plays?.length, free, "the free ones do have an address");
  }
  assert.ok(count >= 100, `${count} pages`);
});

test("VD-118.02 a planted leak is found, whatever it is and wherever it stands", async () => {
  const drama = await show({ released: 7 });
  const locked = { free: 5, secrets: await secretsOf(drama, 5) };
  for (const secret of locked.secrets.slice(0, 3)) {
    await rowsOf("update app.episodes set title = $2 where drama_id = $1 and number = 6", [
      drama.id,
      secret,
    ]);
    await until(async () => leaks(await page(drama.id), locked).join() === secret);
  }
  const clean = await page(drama.id);
  const [six] = clean.body.episodes.slice(5);
  for (const planted of [{ play: null }, { cover: { query: "" } }, { media_id: 1 }]) {
    const body = { episodes: [{ ...six, ...planted }] };
    assert.equal(leaks({ text: "", body }, locked).length, 1, JSON.stringify(planted));
  }
});
/** Waits up to 5 s for a change to reach the answer. @param {() => Promise<boolean>} seen */
async function until(seen) {
  const end = performance.now() + 5000;
  while (!(await seen())) {
    assert.ok(performance.now() < end, "the change did not arrive within 5 s");
    await wait(50);
  }
}

/** How many of the five free cards play, and what the page says about the age step. @param {Drama} drama */
async function plays(drama) {
  const { body, text, rule } = await page(drama.id);
  const free = body.episodes.slice(0, 5);
  const open = free.filter((/** @type {any} */ e) => e.play !== null).length;
  const addresses = text.split("master.m3u8").length - 1;
  return { said: { step: Boolean(body.age_step), open, addresses }, rule };
}
const GROWN = "rating = 'UA16', descriptors = '{violence}'";

test("VD-118.03 a UA16 drama has 0 play fields and asks for the age step; a UA13 drama has 5", async () => {
  const [grown, teen] = [
    await show({ released: 7 }, GROWN),
    await show({ released: 7 }, "rating = 'UA13', descriptors = '{violence}'"),
  ];
  assert.deepEqual((await plays(grown)).said, { step: true, open: 0, addresses: 0 });
  assert.deepEqual((await plays(teen)).said, { step: false, open: 5, addresses: 5 });
  const more = await page(`${grown.id}/episodes?after=0`);
  assert.equal(more.text.includes("master.m3u8"), false);
});

test("VD-118.03 raised from U to UA16, the addresses are gone from every copy within 60 s", async () => {
  const drama = await show({ released: 6 });
  assert.deepEqual((await plays(drama)).said, { step: false, open: 5, addresses: 5 });
  const mine = `/api/v1/dramas/${drama.id}`;
  const { revision } = await read(await ask(sites.cloudfront.api, `GET ${mine}`, { who: maker }));
  const headers = { "idempotency-key": randomUUID(), "if-match": `"${String(revision)}"` };
  const body = { rating: "UA16", descriptors: ["violence"] };
  const start = performance.now();
  const call = { who: maker, headers, body };
  const raised = await ask(sites.cloudfront.api, `PATCH ${mine}`, call);
  assert.equal(raised.status, 200, await raised.text());
  await until(async () => (await plays(drama)).said.addresses === 0);
  const took = (performance.now() - start) / 1000;
  const { said, rule } = await plays(drama);
  assert.deepEqual(said, { step: true, open: 0, addresses: 0 });
  // The oldest copy a phone can hold: the edge's, asked for just before its refill, kept by the phone for its whole time.
  const kept = [...rule.matchAll(/(?:max-age|s-maxage|revalidate)=(\d+)/gu)].map(([, s]) =>
    Number(s),
  );
  const oldest = took + kept.reduce((sum, s) => sum + s, 0);
  assert.equal(kept.length, 3);
  assert.ok(oldest < 60, `${oldest} s`);
});
