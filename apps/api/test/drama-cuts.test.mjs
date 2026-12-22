// VD-303, VD-305 and VD-307: a pass that was given is taken back, whatever happens in which order. The lines of the block list
// are one set of rules, so the pairs are tested too: at both suppliers, now and with the edge's clock moved on.
import assert from "node:assert/strict";
import { mock, test } from "node:test";
import { cut, endCut, heard, nothingWaits } from "../../../db/test/back-lab.ts";
import { dramaA, sites, passAt, pass, grant, number } from "../../../db/test/play-lab.ts";
import { get, putFiles } from "../../../db/test/edge-lab.ts";
import {
  admin,
  ask,
  asActor,
  asWorker,
  newAccount,
  newDrama,
  read,
  rowOf,
} from "../../../db/test/drama-lab.ts";

/** @typedef {{ who: import("@tribe/fixtures").SeededAccount, grants: string[], passes: any[] }} Case */
const MINUTE = 60_000;
const LOCKED = `${String(dramaA.episodes[5].package)}/master.m3u8`;
const both = Object.values(sites);

/** @param {string} id @param {string} until */
const move = (id, until) =>
  admin.query("update app.pass_blocks set until = $2::timestamptz where id = $1", [id, until]);
/** @param {Case} c */
const signOut = async ({ who }) => {
  const { id } = await rowOf("select id from app.sessions where account_id = $1", [who.id]);
  await asActor(who.id, "select app.end_session($1)", [id]);
};
/** @param {string | undefined} id */
const revoke = (id) =>
  asWorker("update app.grants set revoked_at = now() where id = $1 returning id", [id]);
/** @param {{ api: import("../dist/test/harness.js").Api }} site @param {Case} c @param {string} how */
const given = async ({ api }, { who }, how) =>
  read(await passAt(api, `${String(dramaA.id)}/pass${how}`, who));

const DOWNLOAD = "?download=1";
/**
 * Each case: what is asked for, what happens then, and how the edge answers that very pass afterwards: at once, and with its
 * clock moved on by so many minutes.
 * @type {[name: string, how: string, steps: (c: Case) => Promise<unknown>, codes: [number, number, number?]][]}
 */
const cases = [
  ["nothing happens", "", () => Promise.resolve(), [200, 0]],
  ["cut", "", (c) => cut(c.who), [403, 0]],
  ["cut, and the cut ends", "", async (c) => endCut(await cut(c.who)), [200, 0]],
  [
    "cut for 10 minutes, then without end",
    "",
    async (c) => move(await cut(c.who, 10), "infinity"),
    [403, 20],
  ],
  [
    "cut for 10 minutes, then cut again without end",
    "",
    async (c) => {
      await cut(c.who, 10);
      await cut(c.who);
    },
    [403, 20],
  ],
  [
    "cut off the drama and off everything, and one of the two ends",
    "",
    async (c) => {
      const one = await cut(c.who, undefined, dramaA.id);
      await cut(c.who);
      await endCut(one);
    },
    [403, 0],
  ],
  [
    "cut, signed out, and the cut ends",
    "",
    async (c) => {
      const one = await cut(c.who, 60);
      await signOut(c);
      await endCut(one);
    },
    [403, 0],
  ],
  [
    "signed out, cut, and the cut ends",
    "",
    async (c) => {
      await signOut(c);
      await endCut(await cut(c.who, 60));
    },
    [403, 0],
  ],
  [
    "cut for 10 minutes, and signed out in that time",
    "",
    async (c) => {
      await cut(c.who, 10);
      await signOut(c);
    },
    [403, 20],
  ],
  [
    "the grant is taken back: the open episode may finish",
    "",
    (c) => revoke(c.grants[0]),
    [200, 0],
  ],
  ["the grant is taken back from a 7 day pass", DOWNLOAD, (c) => revoke(c.grants[0]), [403, 1000]],
  [
    "the grant of a 7 day pass is made shorter",
    DOWNLOAD,
    (c) =>
      asWorker("update app.grants set valid_until = now() + interval '1 day' where id = $1", [
        c.grants[0],
      ]),
    [403, 1000],
  ],
  [
    "a 7 day pass: grant taken back, cut, and the cut ends",
    DOWNLOAD,
    async (c) => {
      await revoke(c.grants[0]);
      await endCut(await cut(c.who, 60));
    },
    [403, 1000],
  ],
  [
    "a 7 day pass: cut, grant taken back, and the cut ends",
    DOWNLOAD,
    async (c) => {
      const one = await cut(c.who, 60);
      await revoke(c.grants[0]);
      await endCut(one);
    },
    [403, 1000],
  ],
  [
    "a 7 day pass under two grants, one of them taken back",
    DOWNLOAD,
    (c) => revoke(c.grants[1]),
    [200, 1000, 2],
  ],
];

test("a pass that was given is taken back, in whatever order the reasons come and go, at both suppliers", async () => {
  await admin.query("update app.outbox_events set state = 'done' where state = 'queued'");
  /** @type {{ name: string, codes: [number, number, number?], c: Case }[]} */
  const all = [];
  for (const [name, how, steps, codes] of cases) {
    /** @type {Case} */
    const c = { who: await newAccount(), grants: [], passes: [] };
    for (let i = 0; i < (codes[2] ?? 1); i++) c.grants.push(await grant(c.who, dramaA.id));
    for (const site of both) c.passes.push((await given(site, c, how)).passes[0]);
    await steps(c);
    all.push({ name, codes, c });
  }
  await heard();
  /** @param {number} ahead */
  const seen = async (ahead) => {
    /** @type {Record<string, number[]>} */
    const out = {};
    mock.timers.enable({ apis: ["Date"], now: Date.now() + ahead * MINUTE });
    for (const { name, codes, c } of all)
      if (ahead === 0 || codes[1] === ahead)
        out[name] = await Promise.all(c.passes.map(async (p) => (await get(p, LOCKED)).status));
    mock.timers.reset();
    return out;
  };
  /** @param {number} ahead */
  const wanted = (ahead) =>
    Object.fromEntries(
      all
        .filter(({ codes }) => ahead === 0 || codes[1] === ahead)
        .map(({ name, codes: [status] }) => [name, both.map(() => status)]),
    );
  for (const ahead of [0, 20, 1000])
    assert.deepEqual(await seen(ahead), wanted(ahead), `+${ahead}`);
});

test("a pass that is renewed after the cut stays refused until its last second", async () => {
  await admin.query("update app.outbox_events set state = 'done' where state = 'queued'");
  /** @type {any[]} */
  const late = [];
  for (const { api } of both) {
    const who = await newAccount();
    await grant(who, dramaA.id);
    const body = await read(await pass(api, dramaA.id, who));
    await cut(who);
    const again = await ask(api, `POST /api/v1/dramas/${String(dramaA.id)}/pass/renew`, {
      body: { renew: body.renew },
    });
    const [one] = (await read(again)).passes;
    assert.equal(number(one), number(body.passes[0]));
    late.push(one);
  }
  await heard();
  /** @type {Record<number, number[]>} */
  const seen = {};
  for (const minute of [1, 84, 86, 89, 91]) {
    mock.timers.enable({ apis: ["Date"], now: Date.now() + minute * MINUTE });
    seen[minute] = await Promise.all(late.map(async (p) => (await get(p, LOCKED)).status));
    mock.timers.reset();
  }
  assert.deepEqual(seen, {
    1: [403, 403],
    84: [403, 403],
    86: [403, 403],
    89: [403, 403],
    91: [403, 403],
  });
});

test("the number of a pass, written in another way, is no way around the list", async () => {
  await nothingWaits();
  const who = await newAccount();
  await grant(who, dramaA.id);
  /** @type {[string, { base: string, query: string }][]} */
  const same = [];
  for (const { api, env } of both) {
    const [one] = (await read(await pass(api, dramaA.id, who))).passes;
    const n = String(number(one));
    /** @param {string} other */
    const as = (other) => ({
      base: one.base.replace(`v=${n}`, `v=${other}`),
      query: one.query.replace(`v=${n}`, `v=${other}`),
    });
    for (const other of [n.toUpperCase(), `${n}%20`, `${n}&v=${n}`, ""])
      assert.equal(
        (await get(as(other), LOCKED)).status,
        403,
        `${String(env.EDGE_SUPPLIER)} v=${other}`,
      );
    const first = `%${n.charCodeAt(0).toString(16)}`;
    same.push(
      [String(env.EDGE_SUPPLIER), one],
      [`${String(env.EDGE_SUPPLIER)} encoded`, as(first + n.slice(1))],
    );
  }
  const [plain] = same;
  assert.ok(plain);
  assert.equal((await get(plain[1], LOCKED)).status, 200);
  await cut(who);
  await heard();
  for (const [name, one] of same) assert.equal((await get(one, LOCKED)).status, 403, name);
});

test("a shared free address that was taken off does not come back with a number written onto it", async () => {
  const maker = await newAccount();
  const x = await newDrama(maker.id, { released: 6 });
  await putFiles(x);
  await nothingWaits();
  const plays = await Promise.all(
    both.map(async ({ api }) => {
      const next = await ask(api, `GET /api/v1/public/dramas/${String(x.id)}/next`);
      return (await read(next)).episodes[0].play;
    }),
  );
  const status = async (/** @type {string} */ more) =>
    Promise.all(
      plays.map(async (p) => {
        const query = [p.query, more].filter((part) => part !== "").join("&");
        return (await get(p, p.file, query)).status;
      }),
    );
  assert.deepEqual(await status(""), [200, 200]);
  await admin.query(
    "update app.dramas set rating = 'UA16', descriptors = '{violence}' where id = $1",
    [x.id],
  );
  await heard();
  assert.deepEqual(await status(""), [403, 403]);
  assert.deepEqual(await status("v=0123456789abcdef"), [403, 403]);
});
