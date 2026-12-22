// VD-523: a creator's posts and polls. One vote a person, and no number leaves the server before he voted or it closed.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import { settled } from "./edge-copy.ts";
import { at, items, stage } from "./social-world.ts";

/** @typedef {import("./social-world.ts").Named} Named */
/** @type {import("./social-world.ts").World} */
let w;
/** @type {typeof import("../../apps/worker/dist/src/social/counts.js")} */
let counts;
/** @type {Named} */
let creator;
/** @type {import("./social-world.ts").Drama} */
let drama;

before(async () => {
  ({ w, creator, drama } = await stage("socposts", "app.posts"));
  counts = await import("../../apps/worker/dist/src/social/counts.js");
});
after(async () => {
  await w.close();
});

const TOMORROW = () => new Date(Date.now() + 86_400_000).toISOString();
/** @param {Record<string, unknown>} body */
async function post(body, who = creator, id = randomUUID()) {
  const made = await w.call(`PUT /api/v1/creator/posts/${id}`, who, body);
  return { id, made };
}
const poll = () =>
  post({
    text: "Who is the killer?",
    choices: ["The aunt", "The driver", "Nobody"],
    closes_at: TOMORROW(),
  });
const page = () => w.call(`GET /api/v1/public/channels/${creator.channel}/posts`);
/** The page once it holds the text, or not any more. @param {string} text */
const shows = (text, there = true) => settled(page, (found) => found.includes(text) === there);
/** @param {Named} me @param {string} id */
const mine = async (me, id) =>
  items((await w.call(`GET /api/v1/me/polls?ids=${id}`, me)).body)[0] ?? null;
/** @param {Named} me @param {string} id @param {number} choice */
const vote = (me, id, choice) => w.call(`PUT /api/v1/me/polls/${id}`, me, { choice });

test("a post shows on the channel page, the same for everyone, and only its channel can change it", async () => {
  const [me, rival] = [await w.named(), await w.named()];
  const { id, made } = await post({ text: "Season two starts on Friday", drama_id: drama.id });
  assert.equal(made.status, 200, made.text);
  await shows(id);
  const [guest, signed] = [
    await page(),
    await w.call(`GET /api/v1/public/channels/${creator.channel}/posts`, me),
  ];
  assert.equal(guest.text, signed.text);
  assert.partialDeepStrictEqual(items(guest.body)[0], {
    id,
    text: "Season two starts on Friday",
    drama: { id: drama.id, title: "Secret title" },
    choices: null,
  });
  assert.ok(!guest.text.includes(creator.id));
  assert.equal((await post({ text: "Hijacked" }, rival, id)).made.status, 404);
  assert.equal((await w.call(`DELETE /api/v1/creator/posts/${id}`, rival)).status, 404);
  const nameless = await w.person();
  assert.equal(
    (await w.call(`PUT /api/v1/creator/posts/${randomUUID()}`, nameless, { text: "Hi" })).status,
    409,
  );
  assert.equal(
    (await w.call(`PUT /api/v1/creator/posts/${randomUUID()}`, null, { text: "Hi" })).status,
    401,
  );
  await post({ text: "Season two starts on Sunday", drama_id: drama.id }, creator, id);
  await shows("on Sunday");
  assert.equal((await w.call(`DELETE /api/v1/creator/posts/${id}`, creator)).status, 200);
  await shows("Season two", false);
  assert.equal(
    await w.count("select count(*) n from app.posts where id = $1 and body = ''", [id]),
    1,
  );
});

test("a bad word or an outside link waits, and what staff hide is gone", async () => {
  const waiting = ["Tu k a m i n a", "Join at fan-club.xyz"];
  for (const text of waiting) {
    const { made } = await post({ text });
    assert.equal(at(made.body, "state"), "held", "the creator sees that it waits");
  }
  const planned = await post({ text: "Out tomorrow", publish_at: TOMORROW() });
  assert.equal(planned.made.status, 200);
  const { id } = await post({ text: "All is well here" });
  const now = await shows("All is well here");
  for (const text of [...waiting, "Out tomorrow"]) assert.ok(!now.text.includes(text), text);
  const list = (await w.call("GET /api/v1/creator/posts", creator)).text;
  for (const part of ["Out tomorrow", "fan-club.xyz"]) assert.ok(list.includes(part));
  const hold = "select app.restrict('post', $1, 'hold', 'report', 'harassment', null)";
  await w.work((c) => c.query(hold, [id]));
  await shows("All is well", false);
  const { made } = await post({ text: "All is well again" }, creator, id);
  assert.equal(at(made.body, "state"), "hidden");
  await post({ text: "The next post" });
  const later = await shows("The next post");
  assert.doesNotMatch(later.text, /All is well/u, "an edit does not bring it back");
});

test("two to four choices of at most 65 letters, fixed from the first vote on, and ten posts a day", async () => {
  const poster = await w.named();
  /** @param {string[]} choices */
  const ask = async (choices) =>
    (await post({ text: "Pick", choices, closes_at: TOMORROW() }, poster)).made.status;
  assert.equal(await ask(["One"]), 400);
  assert.equal(await ask(["1", "2", "3", "4", "5"]), 400);
  assert.equal(await ask(["a".repeat(66), "b"]), 400);
  assert.equal(await ask(["a".repeat(65), "b"]), 200);
  const yes = { text: "Pick", choices: ["Yes", "No"], closes_at: TOMORROW() };
  const { id } = await post(yes, poster);
  const turned = { ...yes, choices: ["No", "Yes"] };
  assert.deepEqual(at((await post(turned, poster, id)).made.body, "choices"), ["No", "Yes"]);
  await vote(poster, id, 1);
  assert.equal(at((await post(yes, poster, id)).made.body, "code"), "MOVE_REFUSED");
  assert.equal((await post({ ...turned, text: "Pick one" }, poster, id)).made.status, 200);
  for (let n = 3; n <= 10; n += 1)
    assert.equal((await post({ text: `Post ${n}` }, poster)).made.status, 200);
  assert.equal((await post({ text: "Post 11" }, poster)).made.status, 429);
});

test("one vote a person, changed until the close; no number for anyone else before that", async () => {
  const { id } = await poll();
  const [first, second, watcher] = [await w.named(), await w.named(), await w.named()];
  await Promise.all(Array.from({ length: 20 }, () => vote(first, id, 1)));
  await vote(second, id, 1);
  assert.equal((await vote(second, id, 3)).status, 200);
  await counts.foldCounts(w.work);
  assert.equal(await w.count("select count(*) n from app.votes where target_id = $1", [id]), 2);
  const totals = { votes: [1, 0, 1], percent: [50, 0, 50] };
  assert.partialDeepStrictEqual(await mine(first, id), { id, choice: 1, ...totals });
  assert.partialDeepStrictEqual(await mine(creator, id), { choice: null, ...totals });
  assert.deepEqual(await mine(watcher, id), { id, choice: null, votes: null, percent: null });
  const open = await shows(id);
  const choices = ["The aunt", "The driver", "Nobody"];
  assert.partialDeepStrictEqual(items(open.body)[0], { id, choices, votes: null });
  const counted = "select 1 from app.target_counts where target_id = $1";
  assert.deepEqual(await w.as(watcher, counted, [id]), [], "nor in the table");
  assert.deepEqual(await w.as(watcher, "select 1 from app.votes where target_id = $1", [id]), []);
  assert.doesNotMatch((await w.call(`GET /api/v1/public/counts?ids=${id}`)).text, /vote/u);
  assert.equal((await vote(watcher, id, 4)).status, 400);
  assert.equal((await vote(watcher, randomUUID(), 1)).status, 404);
  assert.equal((await w.call(`PUT /api/v1/me/polls/${id}`, null, { choice: 1 })).status, 401);

  const close = "update app.posts set closes_at = now() - interval '1 second' where id = $1";
  await w.admin.query(close, [id]);
  assert.equal(at((await vote(watcher, id, 1)).body, "code"), "MOVE_REFUSED");
  assert.partialDeepStrictEqual(await mine(watcher, id), { choice: null, ...totals });
  await shows('"votes":[1,0,1]');
  assert.equal(await counts.recount(w.work), 0);
  await w.admin.query(
    "update app.target_counts set n = 70 where target_id = $1 and metric = 'vote_1'",
    [id],
  );
  assert.equal(await counts.recount(w.work), 1);
});

test("the vote of someone the creator blocked looks normal to him and counts for nobody", async () => {
  const { id } = await poll();
  const [me, pest] = [await w.named(), await w.named()];
  await w.as(creator, "insert into app.blocks (owner_id, account_id) values ($1, $2)", [
    creator.id,
    pest.id,
  ]);
  await vote(me, id, 1);
  assert.deepEqual((await vote(pest, id, 2)).body, { choice: 2 });
  assert.equal((await vote(pest, id, 3)).status, 200);
  await counts.foldCounts(w.work);
  assert.partialDeepStrictEqual(await mine(pest, id), { id, choice: 3, votes: [1, 0, 0] });
  assert.partialDeepStrictEqual(await mine(creator, id), { votes: [1, 0, 0] });
  assert.equal(await counts.recount(w.work), 0);
});
