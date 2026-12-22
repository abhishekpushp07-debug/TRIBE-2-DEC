// VD-517: a creator keeps order: a silent block, hide, close, and the held list many at a time.
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { at, items, stage, word } from "./social-world.ts";

/** @typedef {import("./social-world.ts").Person} Person */
/** @type {Person} */
let creator;
/** @type {import("./social-world.ts").Drama} */
let drama;
let ep = "";
/** @type {import("./social-world.ts").World} */
let w;

const page = () => w.newest(ep);
/** @param {Person} me @param {string} text */
const say = (me, text) => w.comment(me, ep, text);

before(async () => {
  ({ w, creator, drama, ep } = await stage("soctools", "app.comments"));
});
after(async () => {
  await w.close();
});

/** @param {import("./social-world.ts").Json} body */
const keys = (body) => (typeof body === "object" && body !== null ? Object.keys(body) : []);
/** @param {Person | null} reader @param {string} words */
async function neverSees(reader, words) {
  const paths = [
    `public/episodes/${ep}/comments?order=newest`,
    "creator/comments?state=held",
    "creator/comments?state=hidden",
  ];
  const seen = await Promise.all(paths.map((path) => w.call(`GET /api/v1/${path}`, reader)));
  for (const answer of seen) assert.ok(!answer.text.includes(words));
}
/** One comment of `me` on a drama of `owner`: 1 when everyone can read it. @param {Person} me @param {Person} owner */
async function shownElsewhere(me, owner) {
  const [episode = ""] = (await w.drama(owner, 1)).episodes;
  const body = { id: randomUUID(), text: "Hi all" };
  await w.call(`POST /api/v1/episodes/${episode}/comments`, me, body);
  return w.count("select count(*) n from app.comments where id = $1 and state = 'shown'", [
    body.id,
  ]);
}

test("a block is silent: the blocked viewer watches, writes and sees his own words, nobody else does", async () => {
  const [pest, fan] = [await w.named(), await w.named()];
  const first = await say(pest, "Buy my course today");
  const block = `PUT /api/v1/me/comments/${word(first.body, "id")}/block`;
  assert.equal((await w.call(block, creator)).status, 200);
  assert.equal((await w.call(block, creator)).status, 200);
  const again = await say(pest, "Buy my course again");
  assert.equal(again.status, 200);
  const normal = await say(fan, "Lovely violin here");
  assert.deepEqual(keys(again.body), keys(normal.body), "his answer looks like any other");
  const edit = `PATCH /api/v1/me/comments/${word(first.body, "id")}`;
  assert.equal((await w.call(edit, pest, { text: "Buy my course soon" })).status, 200);
  const own = await w.call(`GET /api/v1/me/comments?episode=${ep}`, pest);
  assert.equal(own.text.match(/Buy my course/gu)?.length, 2);
  for (const reader of [creator, fan, null]) await neverSees(reader, "Buy my course");
  assert.deepEqual(await w.as(pest, "select app.episode_access($1) as access", [ep]), [
    { access: "free" },
  ]);
  assert.deepEqual(items((await w.call("GET /api/v1/me/blocks", pest)).body), []);
  assert.deepEqual(await w.as(pest, "select 1 from app.blocks"), []);
  assert.equal(await shownElsewhere(pest, fan), 1, "normal on another channel");
  const blocks = await w.call("GET /api/v1/me/blocks", creator);
  assert.ok(!blocks.text.includes(pest.id), "no account id");
  await w.call(`DELETE /api/v1/me/blocks/${word(blocks.body, "items", 0, "id")}`, creator);
  assert.equal(
    (await page()).match(/Buy my course/gu)?.length,
    2,
    "lifting the block brings them back",
  );
});

test("only the creator hides, lets through and closes; anyone else gets the unknown-comment answer", async () => {
  const [me, rival] = [await w.named(), await w.named()];
  await w.drama(rival, 1);
  const sent = await say(me, "Such soft light");
  const path = `/api/v1/creator/comments/${word(sent.body, "id")}`;
  const unknown = await w.call(`PUT /api/v1/creator/comments/${randomUUID()}/hide`, creator);
  for (const who of [me, rival]) {
    for (const tool of ["hide", "pin", "heart"]) {
      for (const verb of ["PUT", "DELETE"]) {
        const refused = await w.call(`${verb} ${path}/${tool}`, who);
        assert.deepEqual(
          [refused.status, at(refused.body, "code")],
          [404, at(unknown.body, "code")],
        );
      }
    }
  }
  assert.equal((await w.call(`PUT ${path}/hide`, null)).status, 401);
  assert.equal((await w.call(`PUT ${path}/hide`, creator)).status, 200);
  assert.ok(!(await page()).includes("Such soft light"));
  const quiet = await w.call(`PATCH /api/v1/me/comments/${word(sent.body, "id")}`, me, {
    text: "Such soft light!",
  });
  assert.equal(quiet.status, 200, "an edit does not tell him it is hidden");
  assert.ok(!(await page()).includes("Such soft light"));
  const close = (/** @type {Person} */ who, /** @type {boolean} */ open) =>
    w.call(`PUT /api/v1/creator/dramas/${drama.id}/comments`, who, { open });
  assert.equal((await close(rival, false)).status, 404);
  assert.equal((await close(creator, false)).status, 200);
  assert.equal(at((await say(me, "Hello?")).body, "code"), "MOVE_REFUSED");
  assert.match(await page(), /"open":false/u);
  await close(creator, true);
});

test("a creator clears the held list many at a time; another creator touches none of it", async () => {
  const [me, rival] = [await w.named(), await w.named()];
  await w.drama(rival, 1);
  /** @type {string[]} */
  const ids = [];
  for (let n = 0; n < 6; n += 1) {
    const sent = await say(me, `See clip ${n} on fan-clips.xyz`);
    ids.push(word(sent.body, "id"));
  }
  const settle = (/** @type {Person} */ who, /** @type {boolean} */ show, chosen = ids) =>
    w.call("PUT /api/v1/creator/comments", who, { ids: chosen, show });
  assert.deepEqual((await settle(rival, true)).body, { changed: 0 });
  assert.deepEqual((await settle(creator, true, ids.slice(0, 3))).body, { changed: 3 });
  assert.deepEqual((await settle(creator, false, ids.slice(3))).body, { changed: 3 });
  assert.equal((await page()).match(/fan-clips/gu)?.length, 3);
  const many = Array.from({ length: 51 }, () => randomUUID());
  assert.equal((await settle(creator, true, many)).status, 400);
});

test("a creator narrows the list to what is not answered, one drama or a word", async () => {
  const [me, other] = [await w.named(), await w.drama(creator, 1)];
  const [elsewhere = ""] = other.episodes;
  const asked = word((await say(me, "Kab aayega season two?")).body, "id");
  const answered = word((await say(me, "Which city is this?")).body, "id");
  const far = word((await w.comment(me, elsewhere, "Season two please")).body, "id");
  const reply = { id: randomUUID(), text: "Jaipur", parent_id: answered };
  await w.call(`POST /api/v1/episodes/${ep}/comments`, creator, reply);
  const list = async (/** @type {string} */ query) => {
    const read = await w.call(`GET /api/v1/creator/comments?${query}`, creator);
    return items(read.body).map((x) => word(x, "id"));
  };
  const open = await list("state=unanswered");
  const about = [asked, answered, far, reply.id];
  assert.deepEqual(
    open.filter((id) => about.includes(id)),
    [far, asked],
  );
  assert.deepEqual(await list(`state=unanswered&drama=${other.id}`), [far]);
  assert.deepEqual(await list("state=shown&word=SEASON%20twooo"), [far, asked]);
  assert.deepEqual(
    items((await w.call("GET /api/v1/creator/comments?state=unanswered", me)).body),
    [],
  );
});
