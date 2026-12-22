// VD-120 (plan 07): one short code for each released drama and episode, and the preview behind it.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { startApi } from "../dist/test/harness.js";
import { creator, draft, openApi, released as release } from "../../../db/test/drama-api.ts";
import { only } from "../../../db/test/drama.ts";
import { SHARED, newCover } from "../../../db/test/link-page.ts";

const { s, call, close } = await openApi("share", startApi);
after(close);
const { account: as, handle, channel } = await creator(s, call);

/** A released drama with six episodes out, and its page. */
async function released() {
  const drama = await release(s, call, [as, 6]);
  const page = await call(`GET /api/v1/public/dramas/${drama.id}`);
  assert.equal(page.status, 200, page.text);
  return { ...drama, page: page.body };
}
/** @param {string} code */
const open = (code) => call(`GET /api/v1/public/s/${code}`);

test("the page carries a code for the drama and each episode; each leads to its target and a preview", async () => {
  const { id, page } = await released();
  const codes = [page.share, ...page.episodes.map((e) => e.share)];
  assert.equal(new Set(codes).size, 7);
  for (const code of codes) assert.match(code, /^[0-9a-hjkmnp-tv-z]{10}$/u);
  const drama = await open(page.share);
  assert.equal(drama.status, 200, drama.text);
  assert.deepEqual(JSON.parse(drama.text), {
    drama_id: id,
    title: "Rang",
    channel: { id: channel.id, handle, name: "Rang Manch" },
    cover: null,
    episode: null,
  });
  const sixth = page.episodes[5];
  const episode = await open(String(sixth?.share).toUpperCase());
  assert.deepEqual(episode.body.episode, { id: sixth?.id, number: 6, title: "", free: false });
  assert.match(episode.headers.get("cache-control") ?? "", /^public, max-age=10, s-maxage=30,/u);
});

test("VD-120.02 a code of what left the public says why; an unknown and a malformed code are one 404", async () => {
  const [one, two] = [await released(), await released()];
  await one.move("episodes/hide", { from: 6 });
  await two.move("hide");
  await s.asWorker("update app.episodes set state = 'removed' where drama_id = $1 and number = 3", [
    one.id,
  ]);
  const missing = await Promise.all(["0000000000", "x"].map(open));
  assert.deepEqual(
    missing.map((a) => a.status),
    [404, 404],
  );
  assert.equal(new Set(missing.map((a) => a.text)).size, 1);
  assert.equal(missing[0]?.text, (await call(`GET /api/v1/public/dramas/${as.id}`)).text);
  const code = (/** @type {typeof one} */ { page }, /** @type {number} */ n) =>
    String(page.episodes[n - 1]?.share);
  const gone = await Promise.all(
    [two.page.share, code(two, 1), code(one, 6), code(one, 3)].map(open),
  );
  assert.deepEqual(
    gone.map((a) => `${a.status} ${a.body.reason}`),
    ["410 unavailable", "410 unavailable", "410 unavailable", "410 rules"],
  );
  for (const { text } of gone) assert.equal(text.includes("Rang"), false);
  assert.equal((await open(one.page.share)).status, 200, "the drama's own code still leads home");
});

test("VD-120.02 every link to a drama that was taken back, removed or removed by law says so in one word, with no title and no cover; what never was is one 404", async () => {
  const [hidden, removed, legal] = [await released(), await released(), await released()];
  /** @param {string} drama @param {string} change */
  const platform = (drama, change) =>
    s.asWorker(`update app.dramas set ${change} where id = $1`, [drama]);
  for (const { id } of [hidden, removed, legal]) await newCover(s, id, SHARED);
  await hidden.move("hide");
  await platform(removed.id, "state = 'removed'");
  await platform(legal.id, "state = 'removed', by_law = true");
  /** The answer for the app and the page for link readers. @param {string} code */
  const both = (code) => Promise.all([open(code), call(`GET /api/v1/public/preview/${code}`)]);
  for (const [{ page }, word] of /** @type {const} */ ([
    [hidden, "unavailable"],
    [removed, "rules"],
    [legal, "legal"],
  ])) {
    const codes = [page.share, ...page.episodes.map((e) => e.share)];
    for (const { status, body, text } of (await Promise.all(codes.map(both))).flat()) {
      assert.deepEqual([status, body.reason], [410, word]);
      assert.doesNotMatch(text, /Rang|\/c\/|\.jpg/u);
    }
  }
  const never = await Promise.all(
    ["0000000000", "x", "<script>"].map((c) => encodeURIComponent(c)).map(both),
  );
  const answers = never.flat().map(({ status, text, headers }) => {
    const same = [...headers].filter(([name]) => name !== "date");
    return { status, text, same };
  });
  assert.deepEqual([answers.length, answers[0]?.status], [6, 404]);
  for (const answer of answers) assert.deepEqual(answer, answers[0]);
});

test("hiding and showing again keeps the code, and no draft has one", async () => {
  const { id, move, page } = await released();
  await move("hide");
  await move("show");
  const rows = await s.seed(
    "select code from app.share_codes where drama_id = $1 and episode_id is null",
    [id],
  );
  assert.equal(only(rows).code, page.share);
  const bare = await draft(call, as, 2);
  assert.equal(
    (await s.seed("select from app.share_codes where drama_id = $1", [bare.id])).length,
    0,
  );
});

test("a creator cannot choose a code, make one for another's drama, or change one", async () => {
  const { id } = await released();
  const other = await creator(s, call);
  const mine = await draft(call, other.account);
  const insert = "insert into app.share_codes (drama_id) values ($1)";
  await assert.rejects(s.as(other.account, insert, [id]), { code: "42501" });
  await assert.rejects(
    s.as(other.account, "insert into app.share_codes (drama_id, code) values ($1, '0123456789')", [
      mine.id,
    ]),
    { code: "42501" },
  );
  for (const change of ["update app.share_codes set code = code", "delete from app.share_codes"])
    await assert.rejects(s.as(as, change), { code: "42501" });
});
