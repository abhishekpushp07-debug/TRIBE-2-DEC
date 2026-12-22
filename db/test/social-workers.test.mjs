// VD-519, VD-520: the limits of a day and "nobody is missed" with several workers and a supplier that takes its time.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { india, Phones, supplier } from "./social-phones.ts";

/** @typedef {import("../../apps/worker/dist/src/social/sender.js").PushSender} PushSender */
/** @type {Phones} */
let p;
before(async () => {
  p = await Phones.open("socworkers");
});
after(async () => {
  await p.w.close();
});
/** Every episode these messages name, one after another. @param {import("../../apps/worker/dist/src/social/sender.js").PushMessage[]} sent */
const episodes = (sent) =>
  sent.flatMap(({ data }) => {
    if (data.kind === "digest") return data.dramas.map((x) => x.episode_id);
    return data.kind === "episode" ? [data.episode_id] : [];
  });
const owed = () => p.w.count("select count(*) n from app.push_sends");

test("a drama and its channel followed: two workers and a slow supplier send one push", async () => {
  await p.clear();
  const { id, channel } = await p.story();
  const { me } = await p.fan([id]);
  await p.w.call(`PUT /api/v1/me/channels/${channel}/follow`, me);
  const episode = await p.release(id, india(1, "12:00"));
  const { sent, send } = supplier(200);
  await p.workers(2, send, [india(1, "12:00"), 1500]);
  assert.deepEqual(episodes(sent), [episode]);
});

test("seven dramas in one minute: two workers and a slow supplier send two pushes and one line for the others", async () => {
  await p.releases(await p.follower(7), india(2, "12:00"));
  const { sent, send } = supplier(200);
  await p.workers(2, send, [india(2, "12:00"), 3000]);
  assert.deepEqual(
    sent.map(({ data }) => data.kind),
    ["episode", "episode"],
  );
  await p.workers(2, send, [india(2, "20:30"), 1500]);
  assert.equal(sent.length, 3);
  const line = sent[2]?.data;
  assert.ok(line?.kind === "digest");
  assert.deepEqual(line.counts, { episode: 5 });
  assert.equal(new Set(episodes(sent)).size, 5, "the line names three of its five");
  assert.equal(await owed(), 0, "all of them confirmed");
});

test("what the supplier refused goes out later, also when two more releases come first", async () => {
  const { sent, send } = supplier();
  let calls = 0;
  /** @type {PushSender} */
  const failing = (messages, ...rest) => {
    calls += 1;
    return calls <= 2 ? Promise.reject(new Error("supplier 503")) : send(messages, ...rest);
  };
  const made = [];
  for (const [n, drama] of (await p.follower(3)).entries()) {
    const when = india(3, `12:0${n}`);
    made.push(await p.release(drama, when));
    if (n < 2) await assert.rejects(p.run(failing, when), /503/u);
  }
  for (const time of ["12:02", "12:05", "12:08", "15:00", "20:30"])
    await p.run(failing, india(3, time));
  assert.deepEqual(new Set(episodes(sent)), new Set(made));
  assert.equal(sent.length, 3, "each once");
  assert.equal(await owed(), 0);
});

test("the night gives one message with every release that still stands in the morning", async () => {
  const { sent, send } = supplier();
  const nights = [india(4, "23:10"), india(4, "23:40"), india(5, "02:00")];
  const made = [];
  for (const drama of await p.follower(3)) {
    /** @type {Date} */
    const when = nights[made.length] ?? india(5, "02:00");
    made.push(await p.release(drama, when));
    await p.run(send, when);
  }
  assert.deepEqual(sent, []);
  await p.w.admin.query("update app.episodes set held = true where id = $1", [made[2]]);
  for (const time of ["08:31", "08:40", "12:00"]) await p.run(send, india(5, time));
  assert.equal(sent.length, 1);
  assert.deepEqual(episodes(sent), made.slice(0, 2));
  assert.equal(await owed(), 0);
});

test("a drama that rang the day before adds no second message to the night", async () => {
  const [one = "", two = ""] = await p.follower(2);
  const { sent, send } = supplier();
  await p.release(one, india(8, "12:00"));
  await p.run(send, india(8, "12:00"));
  const again = await p.release(one, india(9, "02:00"));
  await p.run(send, india(9, "02:00"));
  const last = await p.release(two, india(9, "03:00"));
  await p.run(send, india(9, "03:00"));
  for (const time of ["08:31", "08:40", "12:00"]) await p.run(send, india(9, time));
  assert.equal(sent.length, 2, "one by day, one after the night");
  assert.deepEqual(episodes(sent).slice(1), [again, last]);
});

test("a day that was full at night leaves room for the morning, and a retry takes no second place", async () => {
  const dramas = await p.follower(6);
  const { sent, send } = supplier();
  await p.releases(dramas.slice(0, 3), india(6, "18:00"));
  for (const time of ["18:00", "20:30"]) await p.run(send, india(6, time));
  const night = await p.releases(dramas.slice(3, 4), india(6, "23:30"));
  await p.run(send, india(6, "23:30"));
  assert.equal(sent.length, 3);
  /** @type {PushSender} */
  const refusing = () => Promise.reject(new Error("supplier 503"));
  for (const time of ["08:31", "08:35"])
    await assert.rejects(p.run(refusing, india(7, time)), /503/u);
  await p.releases(dramas.slice(4), india(7, "08:36"));
  for (const time of ["08:36", "08:45", "20:30"]) await p.run(send, india(7, time));
  assert.equal(sent.length, 6, "three on the second day, the night's among them");
  assert.ok(night.every((id) => episodes(sent).includes(id)));
});
