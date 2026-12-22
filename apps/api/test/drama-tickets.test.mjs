// VD-311, VD-502.06 and VD-506.05 with the plan's numbers: tickets that are broken, marked by hand, renewed after days offline, kept
// after a sign-out, handed on to the next person, or made with a key that is on its way out.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { test } from "node:test";
import {
  beacon,
  call,
  drama,
  ep,
  events,
  seconds,
  send,
  state,
  ticket,
} from "../../../db/test/beacon-lab.ts";
import { creator, merge, open, row, rows, ticketFor } from "../../../db/test/viewer-lab.ts";
import {
  asActor,
  ask,
  boot,
  built,
  DAY,
  HOUR,
  inLines,
  KEY,
  links,
  newAccount,
  newDrama,
  read,
  refusal,
  rowOf,
  uuid,
  wait,
} from "../../../db/test/drama-lab.ts";

const { ticketDesk } = await built("apps/api/dist/src/drama/watch/ticket.js");
const NEXT = randomBytes(32).toString("hex");
const count = (/** @type {number} */ n) => Array.from({ length: n }, (_, i) => i);
const claims = () => ({
  viewer: uuid(),
  member: false,
  grown: false,
  paused: false,
  beacons: 8000,
  expires: seconds() + 3600,
});
/** @param {{ id: string }} who */
const signOut = async (who) => {
  const { id } = await rowOf("select id from app.sessions where account_id = $1", [who.id]);
  await asActor(who.id, "select app.end_session($1)", [id]);
};

const nowhere = new URL(links.app_user);
nowhere.port = "1";
/** A process that finds no database: whatever it answers, it answers from memory. */
const alone = await boot({ DATABASE_URL: nowhere.href });

const doors = {
  records: (/** @type {string} */ text) => send(text, [beacon()], { at: alone }),
  history: (/** @type {string} */ text) =>
    ask(alone, "GET /api/v1/viewer/history", { ticket: text }),
};

test("10,000 broken tickets of six kinds get one answer, without a database and without a word in the log", async () => {
  const foreign = ticketDesk(NEXT);
  const change = (/** @type {string} */ text, /** @type {number} */ at) =>
    [text.slice(0, at), text[at] === "A" ? "B" : "A", text.slice(at + 1)].join("");
  const kinds = [
    (/** @type {number} */ i) => change(ticket(), i % 56),
    (/** @type {number} */ i) => ticket(uuid(), { expires: seconds() - 1 - i }),
    () => foreign.make(claims()),
    () => "",
    (/** @type {number} */ i) =>
      i % 4 < 2 ? ticket().slice(0, 1 + (i % 55)) : `${ticket()}${"A".repeat(1 + (i % 9))}`,
    () => randomBytes(42).toString("base64url"),
  ];
  const seen = new Set();
  await inLines(
    count(10_000),
    async (i) => {
      const door = i % 4 < 2 ? doors.records : doors.history; // every kind meets both
      const r = await door((kinds[i % 6] ?? kinds[3])(i));
      seen.add([r.status, (await r.text()).replace(/[0-9a-f-]{36}/gu, "")].join(" "));
    },
    40,
  );
  assert.equal(seen.size, 1, [...seen].join("\n").slice(0, 500));
  assert.match(String([...seen][0]), /^401 .*"TICKET_INVALID"/u);
  const log = alone.logs.join("\n");
  assert.match(log, /beacons/u);
  assert.doesNotMatch(
    log,
    /[\w-]{41,}|error|ECONNREFUSED/u,
    "no ticket, and not one try to reach the database",
  );
  assert.equal(
    (await send(ticket(), [beacon()], { at: alone })).status,
    503,
    "a good one would need the database",
  );
});

test("the 429 of a flood comes before the database: a process without one gives it too", async () => {
  const flood = ticket();
  const calls = count(10).map(() =>
    send(
      flood,
      count(20).map(() => beacon()),
      { at: alone },
    ),
  );
  const codes = (await Promise.all(calls)).map((r) => r.status).sort();
  assert.deepEqual(codes, [429, 429, 429, 429, 503, 503, 503, 503, 503, 503]);
});

test("each mark set by hand in 1,000 tickets: none is taken", async () => {
  const desk = ticketDesk(KEY);
  for (const mark of ["member", "grown", "paused"])
    for (let i = 0; i < 1000; i++) {
      const mine = claims();
      const [plain, marked] = [mine, { ...mine, [mark]: true }].map((c) =>
        Buffer.from(desk.make(c), "base64url"),
      );
      if (!plain || !marked) throw new Error("no ticket");
      const place = plain.findIndex((byte, i) => byte !== marked[i]);
      plain[place] = Number(marked[place]);
      assert.equal(desk.read(plain.toString("base64url")), null, mark);
    }
  const grown = Buffer.from((await ticketFor()).ticket, "base64url");
  grown[1] = 2;
  assert.equal((await ticketFor({ ticket: grown.toString("base64url") })).age_confirmed, false);
});

/** @typedef {{ ticket: string, viewer: string }} Phone */
/** @typedef {import("../dist/test/harness.js").Api} Api */
const renew = async (/** @type {Phone} */ phone, /** @type {Api} */ at) => {
  phone.ticket = String((await ticketFor({ ticket: phone.ticket }, at)).ticket);
};
/** 25 calls a second of 20 records each for two seconds, over two processes; every third phone renews first. @param {Phone[]} phones @param {[Api, Api]} pair */
async function twoSeconds(phones, pair) {
  const one = async (/** @type {number} */ i) => {
    const [first, second] = i % 2 > 0 ? pair : [pair[1], pair[0]];
    const phone = phones[i % phones.length] ?? assert.fail("no phone");
    if (i % 3 === 0) await renew(phone, first);
    const r = await send(
      phone.ticket,
      count(20).map(() => beacon()),
      { at: second },
    );
    return `${r.status} ${String((await read(r)).accepted)}`;
  };
  const answers = [];
  for (const i of count(50)) {
    answers.push(one(i));
    await wait(40);
  }
  return Promise.all(answers);
}

test("the keys change under 500 records a second: no record is refused, and an old ticket ends in a fresh one, not in an error", async () => {
  const start = (/** @type {string} */ keys) => boot({ VIEWER_TICKET_KEYS: keys });
  const [a, b, c, d] = [
    await start(KEY),
    await start(`${KEY},${NEXT}`),
    await start(`${NEXT},${KEY}`),
    await start(NEXT),
  ];
  const phones = count(60).map(() => {
    const viewer = uuid();
    return { viewer, ticket: ticket(viewer) };
  });
  const old = ticket(uuid());
  // Two settings always serve side by side. Before the old key goes, the longest life of a ticket passes: every phone has renewed.
  const answers = [
    ...(await twoSeconds(phones, [a, b])),
    ...(await twoSeconds(phones.slice(20), [b, c])),
  ];
  for (const phone of phones) await renew(phone, c);
  answers.push(...(await twoSeconds(phones, [c, d])));
  assert.deepEqual([...new Set(answers)], ["200 20"]);
  const desk = ticketDesk(NEXT);
  for (const p of phones) assert.equal(desk.live(p.ticket)?.viewer, p.viewer);
  const fresh = await ticketFor({ ticket: old }, d);
  assert.equal(fresh.kind, "guest");
  assert.notEqual(desk.live(fresh.ticket)?.viewer, open(old).viewer);
  assert.equal((await send(fresh.ticket, [beacon()], { at: d })).status, 200);
});

test("the ticket of an ended session reads nothing in any of its 24 hours, and what was watched before the end is kept once", async () => {
  const who = await newAccount();
  const mine = (/** @type {number} */ hours) =>
    ticket(who.id, { member: true, expires: seconds() + hours * 3600 });
  const before = [1, 2, 3].map((n) => beacon({ episode: ep(n), at: Date.now() - 60_000 * n }));
  await send(mine(24), before.slice(0, 1));
  assert.equal((await read(await call("GET history", { who }))).items.length, 1);
  await signOut(who);
  for (const hours of count(24))
    for (const path of ["history", `progress?drama=${String(drama.id)}`])
      for (const more of [{ ticket: mine(hours + 1) }, { who, ticket: mine(hours + 1) }])
        assert.equal((await call(`GET ${path}`, more)).status, 401, `${hours} ${path}`);
  for (let i = 0; i < 2; i++) assert.equal((await read(await send(mine(1), before))).accepted, 3);
  assert.equal((await state(who.id)).length, 3);
  assert.equal(new Set((await events(who.id)).map((/** @type {any} */ e) => e.id)).size, 3);
});

test("a guest ticket joins the first who signs in: 12 dramas for A, none for B, who gets only what was played after A had left", async () => {
  const [a, b] = [await newAccount(), await newAccount()];
  const first = (await ticketFor()).ticket;
  const guest = open(first).viewer;
  for (const i of count(12)) {
    const one = await newDrama(creator.id, { released: 5 });
    await row(guest, one.episodes[0].id, { position: 5000, seq: Date.now() - i });
  }
  const history = async (/** @type {any} */ who) =>
    (await read(await call("GET history", { who }))).items;
  await merge(a, first);
  const kept = await rows(a.id);
  for (let i = 0; i < 4; i++) await merge(a, first);
  assert.deepEqual(await rows(a.id), kept);
  assert.equal((await history(a)).length, 12);
  await signOut(a);
  for (let i = 0; i < 5; i++) assert.deepEqual(await merge(b, first), { moved: 0, state: "taken" });
  assert.deepEqual([(await history(b)).length, await rows(a.id)], [0, kept]);
  const second = (await ticketFor({ ticket: first })).ticket;
  await send(
    second,
    [1, 2, 3].map((n) => beacon({ episode: ep(n) })),
  );
  await merge(b, second);
  assert.deepEqual(Object.keys(await rows(b.id)).sort(), [ep(1), ep(2), ep(3)].sort());
  const third = (await ticketFor({ ticket: second })).ticket;
  assert.equal(new Set([first, second, third].map((text) => open(text).viewer)).size, 3);
});

test("three days offline: the old ticket brings back the same guest, whose stored records are all taken; a changed one brings a new guest", async () => {
  const viewer = uuid();
  const old = ticket(viewer, { expires: Math.floor((Date.now() - 2 * DAY) / 1000) });
  const stored = count(60).map((i) =>
    beacon({ at: Date.now() - 3 * DAY + i * HOUR, episode: uuid() }),
  );
  assert.deepEqual(await refusal(await send(old, stored.slice(40))), [401, "TICKET_INVALID"]);
  const fresh = await ticketFor({ ticket: old });
  assert.equal(open(fresh.ticket).viewer, viewer);
  for (const i of [0, 20, 40]) {
    const r = await send(fresh.ticket, stored.slice(i, i + 20));
    assert.deepEqual([r.status, (await read(r)).accepted], [200, 20]);
  }
  assert.equal((await state(viewer)).length, 60);
  for (const byte of [5, 30]) {
    const cheat = Buffer.from(old, "base64url");
    cheat[byte] = Number(cheat[byte]) ^ 1; // the guest's id, the signature
    const text = cheat.toString("base64url");
    assert.deepEqual(await refusal(await send(text, stored.slice(0, 1))), [401, "TICKET_INVALID"]);
    const other = await ticketFor({ ticket: text });
    assert.equal(other.kind, "guest");
    assert.notEqual(open(other.ticket).viewer, viewer);
  }
});
