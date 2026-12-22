// VD-413.10 to VD-413.15 (plan 07): channels in a search: the exact handle first, the real one before its copies, and none
// that is suspended or closed.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { only } from "./drama.ts";
import { creator } from "./drama-api.ts";
import { channels, times } from "./feed-world.ts";
import { openSearch } from "./search-app.ts";
import { release } from "./search-world.ts";
import { startApi } from "../../apps/api/dist/test/harness.js";

const app = await openSearch("search_channels", startApi);
after(() => app.close());
before(async () => {
  assert.equal((await app.ask("kuch bhi")).status, 200, "the search answers");
});

/** Channels with these names and handles, in order. @param {readonly { name: string, handle?: string, watched?: number }[]} wanted */
async function open(wanted) {
  const ids = await channels(app.s, wanted.length);
  for (const [n, { name, handle, watched = 0 }] of wanted.entries()) {
    await app.s.seed("update app.channels set name = $2 where id = $1", [ids[n], name]);
    if (handle !== undefined) await rename(ids[n], handle);
    await app.s.seed("update app.search_channels set watched = $2 where channel_id = $1", [
      ids[n],
      watched,
    ]);
  }
  return ids;
}
/** @param {string | undefined} channel @param {string} handle */
async function rename(channel, handle) {
  await app.s.seed("update app.handles set current = false where channel_id = $1 and current", [
    channel,
  ]);
  await app.s.seed("insert into app.handles (handle, channel_id) values ($1, $2)", [
    handle,
    channel,
  ]);
}
/** @param {string} q */
const cards = async (q) => (await app.ask(q)).body.channels;

const letters = (/** @type {number} */ n) =>
  Array.from(String(n), (digit) => "bdfghjkmnp"[Number(digit)] ?? "").join("a");

test("VD-413.10 an exact handle puts its channel first, with or without the @ and in any letter case", async () => {
  const handles = times(60, (n) => `natak_${letters(n + 100)}`);
  const ids = await open(handles.map((handle, n) => ({ name: `Ghar ${n}`, handle })));
  await release(
    app.s,
    handles.slice(0, 20).map((title) => ({ title })),
  );
  for (const [n, handle] of handles.entries())
    for (const typed of [
      handle,
      `@${handle}`,
      `@${handle.toUpperCase()}`,
      handle.replace("n", "N"),
    ])
      assert.equal((await cards(typed))[0]?.id, ids[n], typed);
  assert.deepEqual(
    (await app.ask(`@${handles[0] ?? ""}x`)).body.channels,
    [],
    "an unknown handle finds no other",
  );
  assert.deepEqual((await app.ask(`@${handles[0] ?? ""}x`)).body.dramas, []);
});

test("VD-413.11 channels of one name stand by how much they are watched, all of them on top", async () => {
  const ids = await open([
    { name: "Chai Pani", watched: 5 },
    { name: "Chai Pani", watched: 900 },
    { name: "chai  pani!", watched: 40 },
    { name: "Chai Pani Shorts", watched: 5000 },
  ]);
  assert.deepEqual(
    (await cards("Chai Pani")).map((card) => card.id),
    [ids[1], ids[2], ids[0]],
  );
});

test("VD-413.12 a copy never stands before the real channel, and an old handle finds the renamed one", async () => {
  const names = times(20, (n) => `Rang Bhoomi ${letters(n + 200)}`);
  const real = await open(
    names.map((name, n) => ({ name, handle: `rang_bhoomi_${letters(n + 200)}`, watched: 10 })),
  );
  await open(
    names.flatMap((name) => [
      { name: name.replace("a", "а"), watched: 9000 },
      { name: name.replaceAll("o", "0"), watched: 9000 },
      { name: `${name}.` },
      { name: name.replace("oo", "ooo"), watched: 9000 },
    ]),
  );
  for (const [n, name] of names.entries()) {
    assert.equal((await cards(name))[0]?.id, real[n], name);
    assert.equal((await cards(`@rang_bhoomi_${letters(n + 200)}`))[0]?.id, real[n]);
  }
  for (const [n, id] of real.entries()) {
    await rename(id, `naya_manch_${letters(n + 300)}`);
    const card = only((await cards(`rang_bhoomi_${letters(n + 200)}`)).slice(0, 1));
    assert.deepEqual([card.id, card.handle], [id, `naya_manch_${letters(n + 300)}`]);
  }
});

test("VD-413.14 the dramas under a channel are the first of its page, and the channel tab holds no drama", async () => {
  const [id = ""] = await open([{ name: "Saanjh Savera", handle: "saanjh_savera" }]);
  await release(
    app.s,
    times(12, (n) => ({ channel: id, title: `Saanjh ${n}`, minutes: 12 - n })),
  );
  await app.s.seed(
    "insert into app.target_counts (target_id, metric, n) values ($1, 'follows', 41)",
    [id],
  );
  const card = only(await cards("saanjh savera"));
  const page = (await app.call("GET /api/v1/public/channels/saanjh_savera")).body;
  assert.deepEqual(
    [card.name, card.handle, card.followers, card.drama_count],
    ["Saanjh Savera", "saanjh_savera", 41, 12],
  );
  assert.ok(card.dramas.length >= 3);
  assert.deepEqual(
    card.dramas.map((drama) => drama.id),
    page.dramas.slice(0, card.dramas.length).map((drama) => drama.id),
  );
  const tab = (await app.ask({ q: "saanjh", kind: "channels" })).body;
  assert.deepEqual([tab.dramas, tab.channels.map((one) => one.id)], [[], [id]]);
  await open(times(30, (n) => ({ name: `Bada Parda ${n}` })));
  const first = (await app.ask({ q: "bada parda", kind: "channels" })).body;
  const second = (await app.ask({ q: "bada parda", kind: "channels", after: String(first.next) }))
    .body;
  assert.equal(new Set([...first.channels, ...second.channels].map((one) => one.id)).size, 30);
  assert.equal(second.next, null);
});

test("VD-413.15 a suspended or closed channel is never found, nor are its dramas, by guest, member or its own creator", async () => {
  const { account, handle, channel } = await creator(app.s, app.call);
  await app.s.seed("update app.channels set name = 'Band Darwaza' where id = $1", [channel.id]);
  await release(app.s, [{ channel: channel.id, title: "Khidki Ek" }]);
  const viewers = [undefined, await app.s.account(), account];
  /** What each viewer finds by handle, by name and by a title. */
  const seen = async () => {
    const asked = ["band darwaza", `@${handle}`, "khidki ek"].flatMap((q) =>
      viewers.map(async (as) => {
        const { channels: found, dramas } = (await app.ask(q, { as })).body;
        return found.length + dramas.length;
      }),
    );
    return (await Promise.all(asked)).join("");
  };
  const states = [
    ["active", "222111111"],
    ["suspended", "000000000"],
    ["closed", "000000000"],
    ["active", "222111111"],
  ];
  for (const [state, wanted] of states) {
    await app.s.asWorker("update app.channels set state = $2 where id = $1", [channel.id, state]);
    const start = performance.now();
    while ((await seen()) !== wanted) {
      assert.ok(performance.now() - start < 10_000, `${String(state)}: ${await seen()}`);
      await new Promise((done) => setTimeout(done, 200));
    }
  }
});
