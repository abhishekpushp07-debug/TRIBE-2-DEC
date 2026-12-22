// VD-511.01, VD-511.02: a follow is one state on every phone, in the list, on the button and in the public number, and a drama
// and its channel are followed each for itself.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import {
  crowd,
  lost,
  publicCounts,
  release,
  story,
  times,
  twoPhones,
  whole,
} from "./numbers-lab.ts";
import { at, items, word, World } from "./social-world.ts";

/** @typedef {import("./social-world.ts").Person} Person */
const FOLLOWS = "/api/v1/me/follows";
/** @type {World} */
let w;
before(async () => {
  w = await World.open("followstate", "app.releases");
});
after(async () => {
  await w.close();
});

/** The targets whose button says that this phone follows them. @param {Person} phone @param {readonly string[]} ids */
async function pressed(phone, ids) {
  const read = await w.call(`GET /api/v1/me/reactions?ids=${ids.join(",")}`, phone);
  return items(read.body)
    .filter((card) => at(card, "follow") === true)
    .map((card) => word(card, "id"));
}
/** List and button of both phones and the public number say what the model says. @param {Person[]} phones @param {Set<string>} model
 * @param {Map<string, number>} crowds how many others follow each target */
async function agree(phones, model, crowds) {
  const ids = [...crowds.keys()];
  for (const phone of phones) {
    const list = (await whole(w, FOLLOWS, phone)).map((row) => word(row, "id"));
    assert.deepEqual(list.toSorted(), [...model].toSorted(), "the list");
    assert.deepEqual(new Set(await pressed(phone, ids)), model, "the button");
  }
  assert.deepEqual(
    (await publicCounts(w, ids)).map((card) => [at(card, "id"), at(card, "follows")]),
    [...crowds].map(([id, others]) => [id, others + Number(model.has(id))]),
    "the count",
  );
}

test("VD-511.01 1,000 random moves from two phones, one answer in ten lost: list, button and count as the model", async () => {
  const phones = await twoPhones(w);
  const dramas = await Promise.all(times(8, () => story(w)));
  const targets = [
    ...dramas.map(({ id }) => ({ id, path: `dramas/${id}` })),
    ...dramas.slice(0, 4).map(({ channel }) => ({ id: channel, path: `channels/${channel}` })),
  ];
  const crowds = new Map(targets.map(({ id }, n) => [id, n % 3]));
  for (const [target, size] of crowds) await crowd(w, { target, kind: "follow", size });
  /** @type {Set<string>} */
  const model = new Set();
  let drops = 0;
  /** One tap; the phone that got no answer sends the same again. @param {Person} phone @param {(typeof targets)[number]} target */
  const move = async (phone, { id, path }) => {
    const on = Math.random() < 0.5;
    const route = `${on ? "PUT" : "DELETE"} /api/v1/me/${path}/follow`;
    if (Math.random() < 0.1) {
      drops += 1;
      await lost(w, route, phone);
    }
    const answer = await w.call(route, phone);
    assert.deepEqual([answer.status, answer.body], [200, { on }]);
    if (on) model.add(id);
    else model.delete(id);
  };
  for (let done = 0; done < 1000; done += 2) {
    const [left, right] = targets.toSorted(() => Math.random() - 0.5);
    assert.ok(left && right);
    await Promise.all([move(phones[0], left), move(phones[1], right)]);
    if (done % 100 === 98) await agree(phones, model, crowds);
  }
  assert.ok(drops > 50 && drops < 160, `${drops} answers were lost`);
});

/** Somebody follows these of a drama and its channel; then this drama and another of the channel have a release. What does he
 * find in his list, in his alerts and on the two buttons? @param {("dramas" | "channels")[]} kinds */
async function readsAfter(kinds) {
  const [me, drama] = [await w.person(), await story(w)];
  const second = await w.admin.query(
    `insert into app.dramas (channel_id, owner_id, title, language, genres, rating, ai_made, state, published_at)
       select channel_id, owner_id, 'Second title', language, genres, rating, ai_made, state, now() from app.dramas where id = $1 returning id`,
    [drama.id],
  );
  const sister = String(second.rows[0].id);
  for (const kind of kinds) {
    const id = kind === "dramas" ? drama.id : drama.channel;
    assert.equal((await w.call(`PUT /api/v1/me/${kind}/${id}/follow`, me)).status, 200);
  }
  await release(w, { id: drama.id, number: 2 });
  await release(w, { id: sister, number: 1 });
  const names = new Map([
    [drama.id, "drama"],
    [drama.channel, "channel"],
    [sister, "sister"],
  ]);
  const named = (/** @type {string[]} */ ids) => ids.map((id) => names.get(id)).toSorted();
  const alerts = items((await w.call("GET /api/v1/me/alerts", me)).body);
  return {
    list: named((await whole(w, FOLLOWS, me)).map((row) => word(row, "id"))),
    told: named(alerts.map((alert) => word(alert, "drama_id"))),
    on: named(await pressed(me, [...names.keys()])),
  };
}

test("VD-511.02 drama, channel, both or neither: each follows for itself, and one release tells in three of four", async () => {
  assert.deepEqual(await readsAfter([]), { list: [], told: [], on: [] });
  assert.deepEqual(await readsAfter(["dramas"]), {
    list: ["drama"],
    told: ["drama"],
    on: ["drama"],
  });
  const both = ["drama", "sister"];
  assert.deepEqual(await readsAfter(["channels"]), {
    list: ["channel"],
    told: both,
    on: ["channel"],
  });
  assert.deepEqual(await readsAfter(["dramas", "channels"]), {
    list: ["channel", "drama"],
    told: both,
    on: ["channel", "drama"],
  });
});
