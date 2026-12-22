// VD-413.10 to VD-413.15 (plan 07): channels in a search: the exact handle first, the real one before its copies, and none
// that is suspended or closed.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { only } from "./drama.ts";
import { creator } from "./drama-api.ts";
import { channels, times } from "./feed-world.ts";
import { openSearch } from "./search-app.ts";
import { release } from "./search-world.ts";

const app = await openSearch("search_channels");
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

test("VD-413.12 none of 100 copies stands before the real channel, and 50 old handles find the renamed one: 150 of 150", async (t) => {
  const real = times(100, (n) => ({
    name: `Rang Bhoomi ${letters(n + 200)}`,
    handle: `rang_bhoomi_${letters(n + 200)}`,
    watched: 10,
  }));
  /** A look-alike letter, a number for a letter, a dot, one more letter; watched far more than the real one. */
  const copies = [
    (/** @type {string} */ name) => name.replace("a", "а"),
    (/** @type {string} */ name) => name.replaceAll("o", "0"),
    (/** @type {string} */ name) => `${name}.`,
    (/** @type {string} */ name) => name.replace("oo", "ooo"),
  ];
  const ids = await open(real);
  const fakes = await open(
    real.map(({ name }, n) => ({
      name: copies[n % 4]?.(name) ?? "",
      watched: n % 4 === 2 ? 0 : 9000,
    })),
  );
  let [right, close] = [0, 0];
  for (const [n, { name, handle }] of real.entries()) {
    const found = (await cards(name)).map((card) => card.id);
    assert.equal(found[0], ids[n], name);
    if (found.includes(fakes[n] ?? "")) close += 1;
    assert.equal((await cards(`@${handle}`))[0]?.id, ids[n], handle);
    right += 1;
  }
  for (const [n, { handle }] of real.slice(0, 50).entries()) {
    const now = `naya_manch_${letters(n + 300)}`;
    await rename(ids[n], now);
    const card = only((await cards(handle)).slice(0, 1));
    assert.deepEqual([card.id, card.handle], [ids[n], now]);
    right += 1;
  }
  assert.equal(right, 150);
  t.diagnostic(`${close} of the 100 copies stood right behind the real one`);
  assert.ok(close >= 50, "the copies match what is typed as well");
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
