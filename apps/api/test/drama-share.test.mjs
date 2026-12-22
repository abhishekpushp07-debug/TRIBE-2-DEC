// VD-120 (plan 07): one short code for each released drama and episode, and the preview behind it.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { startApi } from "../dist/test/harness.js";
import { creator, draft, openApi, released as release } from "../../../db/test/drama-api.ts";
import { only } from "../../../db/test/drama.ts";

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
  assert.match(episode.headers.get("cache-control") ?? "", /^public, max-age=30, s-maxage=60,/u);
});

test("a withdrawn target, a private one and an unknown or malformed code are the same 404 bytes", async () => {
  const [one, two] = [await released(), await released()];
  await one.move("episodes/hide", { from: 2 });
  await two.move("hide");
  const gone = [one.page.episodes[1]?.share, two.page.share, two.page.episodes[0]?.share];
  const answers = await Promise.all(["0000000000", "x", ...gone.map(String)].map(open));
  assert.deepEqual(
    answers.map((a) => a.status),
    [404, 404, 404, 404, 404],
  );
  assert.equal(new Set(answers.map((a) => a.text)).size, 1);
  const unknown = await call(`GET /api/v1/public/dramas/${as.id}`);
  assert.equal(answers[0]?.text, unknown.text);
  assert.equal((await open(one.page.share)).status, 200, "the drama's own code still leads home");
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
