// VD-523: the pictures of a post from the phone to a second account: up to ten, each judged before anybody sees the post, drawn
// again without a trace of the camera, and gone from the edge when the post goes.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import { standIn } from "../../apps/worker/dist/test/media/shop.js";
import { settled } from "./edge-copy.ts";
import { photo } from "./photo.ts";
import { pictureLab } from "./picture-lab.ts";
import { at, items, word } from "./social-world.ts";

/** @typedef {import("./social-world.ts").Json} Json */
const lab = await pictureLab("postpic");
after(() => lab.close());
const { w, bench } = lab;
const [creator, reader] = [await w.named(), await w.named()];
await w.call(`PUT /api/v1/me/channels/${creator.channel}/follow`, reader);
const bytes = await photo(bench.root);
const FOLLOWED = "GET /api/v1/me/following/posts";
const PAGE = `GET /api/v1/public/channels/${creator.channel}/posts`;

const picture = () => ({ id: randomUUID(), type: "image/jpeg", bytes: bytes.length });
/** @param {string} text @param {{ id: string }[]} pictures */
async function post(text, pictures, { id = randomUUID(), who = creator } = {}) {
  const made = await w.call(`PUT /api/v1/creator/posts/${id}`, who, { text, pictures });
  return { id, made };
}
/** The phone sends the picture, and the worker looks at it. @param {{ id: string }} one */
async function sent({ id }) {
  await lab.send(creator, { id, bytes });
  return lab.work();
}
/** The channel's page once it holds the text, or not any more. @param {string} text */
const shows = (text, there = true) =>
  settled(
    () => w.call(PAGE),
    (page) => page.includes(text) === there,
  );
/** The pictures of the post that stands first. @param {{ body: Json }} answer */
function shown({ body }) {
  const list = at(items(body)[0] ?? null, "pictures");
  assert.ok(Array.isArray(list));
  return list;
}
/** @param {string} id */
async function mine(id) {
  const list = items((await w.call("GET /api/v1/creator/posts", creator)).body);
  return list.find((entry) => at(entry, "id") === id) ?? null;
}
/** Every file of a post's pictures that anyone could ever load. @param {string} id */
const stored = (id) => bench.stored(`c/${id}`);
/** The address of one size of a picture, as an app puts it together. @param {Json} one */
const address = (one, size = 720) =>
  `${word(one, "play", "base")}${size}.jpg${word(one, "play", "query")}`;
/** @param {string} url */
const status = async (url) => (await lab.bytes(url)).status;

test("ten pictures reach the channel page and Following within 60 s, in their order; the eleventh is refused", async () => {
  const eleven = await post("Eleven", Array.from({ length: 11 }, picture));
  assert.equal(eleven.made.status, 400);
  const ten = Array.from({ length: 10 }, picture);
  const { id, made } = await post("Behind the scenes", ten);
  assert.partialDeepStrictEqual(made.body, { state: "held", reason: "PICTURE" });
  const order = ten.map((one) => ({ id: one.id }));
  assert.partialDeepStrictEqual(made.body, { pictures: order }, "in the order they were sent in");
  const from = performance.now();
  for (const one of ten) {
    assert.doesNotMatch((await w.call(FOLLOWED, reader)).text, /Behind the scenes/u);
    assert.equal(await sent(one), "ready");
  }
  const page = await shows("Behind the scenes");
  const followed = await w.call(FOLLOWED, reader);
  assert.ok(performance.now() - from < 60_000, "within a minute of the first upload");
  for (const answer of [page, followed]) {
    const list = shown(answer);
    assert.equal(list.length, 10);
    for (const one of list) assert.partialDeepStrictEqual(one, { width: 1080, height: 1440 });
    const got = await lab.bytes(address(list[9] ?? null));
    assert.equal(got.status, 200);
    assert.ok(got.body.length > 1000 && got.body.length < 200_000, String(got.body.length));
  }
  assert.partialDeepStrictEqual(await mine(id), { state: "shown", reason: null });
  for (const secret of [creator.id, ...ten.map((one) => one.id)])
    assert.ok(!page.text.includes(secret), "no account and no upload is named");
});

test("nothing of the camera or the place is left in any size that is out", async () => {
  const one = picture();
  const { id } = await post("On set in the old town", [one]);
  assert.match(bytes.toString("latin1"), /Redmi GPS 28\.6139/u, "the upload tells it");
  await sent(one);
  const [out = null] = shown(await shows("On set in the old town"));
  const sizes = at(out, "sizes");
  assert.ok(Array.isArray(sizes) && sizes.length >= 2);
  for (const size of sizes) {
    const got = await lab.bytes(address(out, Number(size)));
    assert.equal(got.status, 200);
    assert.doesNotMatch(got.body.toString("latin1"), /Exif|Redmi|28\.6139|77\.2090|IMG_7/u);
  }
  assert.equal((await stored(id)).length, sizes.length, "and no other file of it is out");
});

test("an unsafe picture, a slur and a dead judge: a second account gets nothing, and the creator sees that it waits", async () => {
  const away = { ...standIn(), score: () => Promise.reject(new Error("the judge is away")) };
  /** @type {[string, () => Promise<string>, { state: string, reason: string | null }][]} */
  const plans = [
    ["An unsafe picture", () => lab.work(0.95), { state: "review", reason: "SAFETY_BLOCKED" }],
    [
      "A judge that is away",
      () => bench.next("quick", { judge: away }),
      { state: "review", reason: "JUDGE_AWAY" },
    ],
    ["Tu k a m i n a", () => lab.work(), { state: "ready", reason: null }],
  ];
  for (const [text, look, ends] of plans) {
    const one = picture();
    const { id } = await post(text, [one]);
    await lab.send(creator, { id: one.id, bytes });
    await look();
    assert.partialDeepStrictEqual(await mine(id), { state: "held", pictures: [ends] }, text);
    if (ends.state === "review") assert.deepEqual(await stored(id), [], "0 bytes are out");
    await post(`After it: ${ends.state} ${text.length}`, []);
    const page = await shows(`After it: ${ends.state} ${text.length}`);
    const followed = await w.call(FOLLOWED, reader);
    for (const answer of [page, followed]) assert.ok(!answer.text.includes(text), text);
    const seen = "select 1 from app.media_assets where id = $1";
    assert.deepEqual(await w.as(reader, seen, [one.id]), [], "nor in the table");
  }
});

test("a picture taken out, a hidden post and a deleted one leave the edge within 60 s", async () => {
  const [kept, out] = [picture(), picture()];
  const { id } = await post("Two stills", [kept, out]);
  for (const one of [kept, out]) await sent(one);
  const [first = "", second = ""] = shown(await shows("Two stills")).map((one) => address(one));
  assert.deepEqual([await status(first), await status(second)], [200, 200]);

  const from = performance.now();
  await post("One still", [kept], { id });
  await lab.takeDowns();
  assert.notEqual(await status(second), 200, "the one taken out");
  assert.equal(await status(first), 200, "the other one stays");
  assert.equal(shown(await shows("One still")).length, 1);

  const hide = "select app.restrict('post', $1, 'hold', 'report', 'nudity', null)";
  await w.work((c) => c.query(hide, [id]));
  await lab.takeDowns();
  assert.notEqual(await status(first), 200, "hidden by staff: the old address is dead");
  assert.ok((await stored(id)).length > 0, "the files wait at a new one");
  assert.partialDeepStrictEqual(await mine(id), { state: "hidden" });
  await shows("One still", false);
  const lift = "select app.lift(r.id, 'MISTAKE') from app.restrictions r where r.target_id = $1";
  await w.work((c) => c.query(lift, [id]));
  const [back = null] = shown(await shows("One still"));
  assert.notEqual(address(back), first);
  assert.equal(await status(address(back)), 200, "and serve again after the lift");

  assert.equal((await w.call(`DELETE /api/v1/creator/posts/${id}`, creator)).status, 200);
  await lab.takeDowns();
  assert.notEqual(await status(address(back)), 200);
  assert.deepEqual(await stored(id), [], "no file is left");
  assert.ok(performance.now() - from < 60_000);
});

test("a picture belongs to one post of its creator, and a stranger reaches neither", async () => {
  const [who, rival] = [await w.named(), await w.named()];
  const one = picture();
  const { id } = await post("Mine", [one], { who });
  const large = { ...picture(), bytes: 20 * 1024 * 1024 + 1 };
  const refused = [
    await post("Stolen", [one], { who: rival }),
    await post("In a second post", [one], { who }),
    await post("Twice", [one, one], { who }),
    await post("Too large", [large], { who }),
  ];
  assert.deepEqual(
    refused.map(({ made }) => made.status),
    [404, 404, 400, 400],
  );
  const kept = "select count(*) n from app.posts where id = any ($1)";
  assert.equal(await w.count(kept, [refused.map((it) => it.id)]), 0, "and nothing is kept");
  assert.equal((await w.call(`GET /api/v1/uploads/${one.id}`, rival)).status, 404);
  assert.equal((await w.call(`DELETE /api/v1/creator/posts/${id}`, who)).status, 200);
  const late = await w.call(`POST /api/v1/uploads/${one.id}/finish`, who, {});
  assert.equal(at(late.body, "code"), "UPLOAD_EXPIRED", "nothing arrives for a deleted post");
});
