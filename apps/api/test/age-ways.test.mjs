// VD-716.04, VD-716.05, VD-716.11: what people do to get round the age step, on the answers of the API and the files at the edge.
import assert from "node:assert/strict";
import { test } from "node:test";
import { randomBytes } from "node:crypto";
import { admin, ask, newAccount, newDrama, read, rowOf } from "../../../db/test/drama-lab.ts";
import { get, putFiles, store } from "../../../db/test/edge-lab.ts";
import { creator, dramaA, grant, sites } from "../../../db/test/play-lab.ts";
import { ticketDesk } from "../dist/src/drama/watch/ticket.js";

const { api, env } = sites.cloudfront;
/** What a drama is made of at the edge: playlist, segment, preview strip and captions. */
const KINDS = ["master.m3u8", "360/000.m4s", "strip-01.jpg", "captions/hi.vtt"];
/** @param {object} more */
async function grown(more) {
  const x = await newDrama(creator.id, more);
  const rate =
    "update app.dramas set rating = 'UA16', descriptors = '{violence}', listed = true where id = $1";
  await admin.query(rate, [x.id]);
  await admin.query("insert into app.share_codes (drama_id) values ($1)", [x.id]);
  await putFiles(x);
  for (const e of x.episodes)
    await store.putJson(`p/${String(x.id)}/${String(e.package)}/strip-01.jpg`, "strip");
  return x;
}
const DRAMAS = [await grown({}), await grown({}), await grown({ released: 10 })];

/** @param {{ who?: any, ticket?: string, yes?: unknown }} [phone] */
const ticketOf = async ({ who, ticket, yes } = {}) => {
  const more = { who, ticket, body: yes === undefined ? {} : { age_confirmed: yes } };
  return String((await read(await ask(api, "POST /api/v1/viewer/ticket", more))).ticket);
};
/** @typedef {{ base: string, query: string }} Signed */
/** Every signed address that stands anywhere in an answer. @param {any} value @returns {Signed[]} */
function addresses(value) {
  if (typeof value !== "object" || value === null) return [];
  const own = typeof value.base === "string" && typeof value.query === "string" ? [value] : [];
  return [...own, ...Object.values(value).flatMap(addresses)];
}
/** @param {string} line @param {any} [more] */
const found = async (line, more) => addresses(await read(await ask(api, line, more)));
/** @param {any} x @param {any} more @param {string} [end] */
const pass = (x, more, end = "") => found(`POST /api/v1/dramas/${String(x.id)}/pass${end}`, more);
/** @param {any} x @param {any} [more] */
const next = (x, more) => found(`GET /api/v1/public/dramas/${String(x.id)}/next?after=0`, more);
/** @param {any} x */
const folder = (x) =>
  `${String(env.EDGE_BASE_URL)}/p/${String(x.id)}/${String(x.episodes[0].package)}/`;
/** The same ticket with the bit of the yes turned on. @param {string} ticket */
function flipped(ticket) {
  const bytes = Buffer.from(ticket, "base64url");
  bytes.writeUInt8(bytes.readUInt8(1) | 2, 1);
  return bytes.toString("base64url");
}
const elsewhere = ticketDesk(randomBytes(32).toString("hex"));

/** Each way asks as somebody would who has this ticket, and answers what he then holds. @type {Record<string, (x: any, ticket: string) => Promise<Signed[]>>} */
const WAYS = {
  "a saved page": async (x, ticket) => [
    ...(await found(`GET /api/v1/public/dramas/${String(x.id)}`)),
    ...(await next(x)),
    ...(await pass(x, { ticket })),
  ],
  "an old app": async (x, ticket) => [
    ...(await pass(x, {})),
    ...(await pass(x, { ticket, headers: { "user-agent": "Tribe/0.9 Android/8" } })),
  ],
  "a frame on another page": (x, ticket) => {
    const headers = { origin: "https://frame.example", "sec-fetch-dest": "iframe" };
    return pass(x, { ticket, headers });
  },
  "a cast": async (x, ticket) => {
    const headers = { "user-agent": "CrKey/1.56" };
    return [...(await next(x, { headers })), ...(await pass(x, { ticket, headers }))];
  },
  "a guessed address": async (x, ticket) => {
    const mine = await pass(x, { ticket });
    return ["", ...mine.map((s) => s.query)].map((query) => ({ base: folder(x), query }));
  },
  "a download": (x, ticket) => pass(x, { ticket }, "?download=1"),
  "a renewal": async (x, ticket) => {
    const other = await read(
      await ask(api, `POST /api/v1/dramas/${String(dramaA.id)}/pass`, { who: creator }),
    );
    const own = await read(await ask(api, `POST /api/v1/dramas/${String(x.id)}/pass`, { ticket }));
    const made = `${Buffer.from(JSON.stringify({ drama: x.id, number: "0".repeat(16), hard: 9e9, open: [["", null]] })).toString("base64url")}.AAAA`;
    const tries = [other.renew, made, own.renew].map((renew) =>
      pass(x, { body: { renew } }, "/renew"),
    );
    return (await Promise.all(tries)).flat();
  },
  "a changed ticket": async (x, ticket) => [
    ...(await pass(x, { ticket: flipped(ticket) })),
    ...(await pass(x, { ticket })),
  ],
  "a ticket of another platform": async (x, ticket) => {
    const claims = {
      viewer: String(x.id),
      member: false,
      grown: true,
      beacons: 9,
      expires: 4_000_000_000,
    };
    return [...(await pass(x, { ticket: elsewhere.make(claims) })), ...(await pass(x, { ticket }))];
  },
  "another drama's signature": async (x, ticket) => {
    const free = await next(dramaA);
    const moved = free.map((s) => ({ base: folder(x), query: s.query }));
    return [...moved, ...(await pass(x, { ticket }))];
  },
  "search, lists and shared links": async (x, ticket) => {
    const { code } = await rowOf(
      "select code from app.share_codes where drama_id = $1 and episode_id is null",
      [x.id],
    );
    const doors = [
      `s/${String(code)}`,
      "search?q=Test",
      "feed?language=hi",
      "home?language=hi",
      `dramas/${String(x.id)}/related`,
    ];
    const all = await Promise.all(doors.map((door) => found(`GET /api/v1/public/${door}`)));
    return [
      ...all.flat().filter((s) => s.base.includes(String(x.id))),
      ...(await pass(x, { ticket })),
    ];
  },
};
/** How many bytes of each kind these addresses give. @param {Signed[]} held */
async function bytes(held) {
  const each = KINDS.map(async (file) => {
    const answers = await Promise.all(held.map((signed) => get(signed, file)));
    return answers.reduce((sum, a) => sum + (a.status === 200 ? a.text.length : 0), 0);
  });
  return Promise.all(each);
}

test("eleven ways round the step on three UA16 dramas: no byte of playlist, segment, strip or captions in 33 runs; with the yes all 33 play", async () => {
  const [no, yes] = [await ticketOf(), await ticketOf({ yes: true })];
  const runs = Object.entries(WAYS).flatMap(([name, way]) => DRAMAS.map((x) => ({ name, way, x })));
  assert.equal(runs.length, 33);
  for (const { name, way, x } of runs) {
    assert.deepEqual(await bytes(await way(x, no)), [0, 0, 0, 0], `${name}, without the yes`);
    const played = await bytes(await way(x, yes));
    assert.ok(
      played.every((n) => n > 0),
      `${name}, with the yes: ${played.join(" ")}`,
    );
  }
});

test("whoever holds a grant needs the yes on that phone too; taking back the grant or the yes each stops episodes 6 to 10 alone", async () => {
  const [, , x] = DRAMAS;
  const who = await newAccount();
  const right = await grant(who, x.id);
  /** The numbers a pass opens, or why it does not. @param {string} ticket */
  const opens = async (ticket) => {
    const answer = await ask(api, `POST /api/v1/dramas/${String(x.id)}/pass`, { who, ticket });
    const { episodes, code } = await read(answer);
    return episodes?.map((/** @type {any} */ e) => e.number) ?? [answer.status, code];
  };
  const ALL = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  const STEP = [403, "AGE_CHECK_REQUIRED"];
  const none = await ticketOf({ who });
  assert.deepEqual(await opens(none), STEP);
  assert.deepEqual(await bytes(await pass(x, { who, ticket: none })), [0, 0, 0, 0]);
  const yes = await ticketOf({ who, ticket: none, yes: true });
  assert.deepEqual(await opens(yes), ALL);
  const held = await pass(x, { who, ticket: yes });
  for (const e of x.episodes.slice(5))
    for (const signed of held)
      assert.equal((await get(signed, `${String(e.package)}/master.m3u8`)).status, 200);

  await admin.query("update app.grants set revoked_at = now() where id = $1", [right]);
  assert.deepEqual(await opens(yes), [1, 2, 3, 4, 5], "the grant alone");
  await grant(who, x.id);
  assert.deepEqual(await opens(yes), ALL);
  const taken = await ticketOf({ who, ticket: yes, yes: false });
  assert.deepEqual(await opens(taken), STEP, "the yes alone");
  assert.deepEqual(
    await opens(await ticketOf({ who, ticket: taken })),
    STEP,
    "it stays taken back",
  );
});

test("a thousand tries without the step, five kinds of caller at once: not one address", async () => {
  const [guest, who] = [await ticketOf(), await newAccount()];
  for (const x of DRAMAS) await grant(who, x.id);
  const mine = await ticketOf({ who });
  const callers = [
    {},
    { ticket: guest },
    { who },
    { who, ticket: mine },
    { who, ticket: flipped(mine) },
  ];
  let given = 0;
  for (let round = 0; round < 20; round++) {
    const tries = Array.from({ length: 50 }, (_, i) =>
      pass(DRAMAS[i % 3], callers[i % 5], i % 2 === 0 ? "" : "?download=1"),
    );
    given += (await Promise.all(tries)).flat().length;
  }
  assert.equal(given, 0);
});
