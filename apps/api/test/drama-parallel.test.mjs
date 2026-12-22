// VD-111.01 (plan 07): twenty parallel inserts, moves and deletes a round, a thousand rounds against a model.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { dice } from "../../../db/test/clips.ts";
import { only, outcome } from "../../../db/test/drama.ts";
import { caller, creator, draft, key, openApi } from "../../../db/test/drama-api.ts";
import { startApi } from "../dist/test/harness.js";

/** @typedef {import("../../../db/test/drama.ts").Account} Account */
/** @typedef {{ number: number, revision: number }} Slot */
/** What one call did: the number it gave out, or the one it was refused. @typedef {{ given?: number, lowest?: boolean, refused?: number }} Done */

const { s, call: here, close } = await openApi("parallel", startApi);
after(close);
const twin = await startApi({ DATABASE_URL: s.url, RATE_LIMIT_PER_MIN: "100000" });
after(twin.stop);
/** Every other call goes to a second process of the API. */
const doors = [here, caller(twin.url)];
let calls = 0;
/** @type {typeof here} */
const call = (route, sent) => (doors[(calls += 1) % 2] ?? here)(route, sent);

/** Of one drama; five dramas go on side by side. */
const [ROUNDS, CALLS] = [100, 20];
/** The numbers a call asks for lie among so many, so that calls meet. */
const RANGE = 40;

/** @param {Awaited<ReturnType<typeof call>>} answer @param {number} number @returns {Done} */
function taken(answer, number) {
  assert.deepEqual([answer.status, answer.body.code], [409, "EPISODE_NUMBER_TAKEN"]);
  return { refused: number };
}

/** One drama and what it must hold: the number and the revision of every slot, as the answers alone tell it. */
class Drama {
  /** @type {Map<string, Slot>} */
  model = new Map();
  /** @param {Account} as @param {string} id @param {() => number} roll */
  constructor(as, id, roll) {
    this.as = as;
    this.id = id;
    this.roll = roll;
    this.base = `/api/v1/dramas/${id}/episodes`;
  }
  /** @param {number} seed */
  static async open(seed) {
    const { account } = await creator(s, call);
    const drama = new Drama(account, (await draft(call, account, 12)).id, dice(seed));
    for (const { id, ...slot } of await drama.stored()) drama.model.set(id, slot);
    return drama;
  }
  async stored() {
    const read =
      "select id, number, revision from app.episodes where drama_id = $1 order by number";
    const rows = await s.as(this.as, read, [this.id]);
    return rows.map(({ id, number, revision }) => ({ id, number, revision }));
  }
  /** @param {string} id @returns {Slot} */
  slot(id) {
    return this.model.get(id) ?? { number: 0, revision: 0 };
  }

  /** @param {string} title @param {number} [number] none: the lowest free one @returns {Promise<Done>} */
  async insert(title, number) {
    const body = { episodes: [{ title, ...(number !== undefined && { number }) }] };
    const made = await call(`POST ${this.base}`, { as: this.as, key: key(), body });
    if (made.status !== 201) return taken(made, number ?? 0);
    const { id, number: given } = only(made.body.episodes.filter((e) => e.title === title));
    this.model.set(id, { number: given, revision: 1 });
    return { given, lowest: number === undefined };
  }
  /** To any other number. @param {string} id @returns {Promise<Done>} */
  async move(id) {
    const { number, revision: match } = this.slot(id);
    const given = ((number + Math.floor(this.roll() * (RANGE - 1))) % RANGE) + 1;
    const sent = { as: this.as, match, body: { number: given } };
    const moved = await call(`PATCH ${this.base}/${id}`, sent);
    if (moved.status !== 200) return taken(moved, given);
    this.model.set(id, { number: given, revision: match + 1 });
    return { given };
  }
  /** They share out their numbers in a new order. @param {readonly string[]} ids @returns {Promise<Done>} */
  async order(ids) {
    const done = await call(`POST ${this.base}/order`, { as: this.as, key: key(), body: { ids } });
    assert.equal(done.status, 200, done.text);
    const numbers = ids.map((id) => this.slot(id).number).toSorted((a, b) => a - b);
    for (const [i, id] of ids.entries())
      this.model.set(id, { number: numbers[i] ?? 0, revision: this.slot(id).revision + 1 });
    return {};
  }
  /** @param {string} id @returns {Promise<Done>} */
  async remove(id) {
    const end = "delete from app.episodes where id = $1 returning id";
    assert.equal(await outcome(s.as(this.as, end, [id])), 1);
    this.model.delete(id);
    return {};
  }

  /** Twenty calls at once. No slot is in the hands of two of them. @param {number} n */
  start(n) {
    const ids = [...this.model.keys()]
      .map((id) => ({ id, place: this.roll() }))
      .toSorted((a, b) => a.place - b.place)
      .map(({ id }) => id);
    const gone = ids.splice(0, Math.min(7, Math.max(0, ids.length - 14)));
    const changes = [
      this.order(ids.splice(0, 3)),
      ...gone.map((id) => this.remove(id)),
      ...ids.splice(0, 6).map((id) => this.move(id)),
    ];
    const news = Array.from({ length: CALLS - changes.length }, (_, i) => {
      const own = 1 + Math.floor(this.roll() * RANGE);
      return this.insert(`r${n}-${i}`, i % 2 === 0 ? undefined : own);
    });
    return Promise.all([...changes, ...news]);
  }
  /** @param {number} n */
  async round(n) {
    const before = [...this.model.values()].map((one) => one.number);
    const done = await this.start(n);
    const rows = await this.stored();
    assert.equal(new Set(rows.map((row) => row.number)).size, rows.length, `round ${n}: a double`);
    const wanted = [...this.model].map(([id, one]) => ({ id, ...one }));
    wanted.sort((a, b) => a.number - b.number);
    assert.deepEqual(rows, wanted, `round ${n}: lost or moved`);
    /** Every number somebody had at some moment of the round. */
    const held = new Set([...before, ...done.map((one) => one.given)]);
    for (const { refused, given = 0, lowest = false } of done) {
      if (refused !== undefined) assert.ok(held.has(refused), `round ${n}: ${refused} was free`);
      for (let low = 1; lowest && low < given; low += 1)
        assert.ok(held.has(low), `round ${n}: ${low} was lower and free`);
    }
    return done;
  }
}

/** Half of the thousand rounds, so that a busy machine ends each in time. @param {readonly number[]} seeds */
async function rounds(seeds) {
  const done = await Promise.all(
    seeds.map(async (seed) => {
      const drama = await Drama.open(seed);
      const all = [];
      for (let n = 1; n <= ROUNDS; n += 1) all.push(...(await drama.round(n)));
      return all;
    }),
  );
  const all = done.flat();
  assert.equal(all.length, 500 * CALLS);
  const given = all.filter((one) => one.given !== undefined).length;
  const refused = all.filter((one) => one.refused !== undefined).length;
  assert.ok(given > 2500 && refused > 500, "the calls really met");
  return `${given} numbers given out, ${refused} refused as taken`;
}
test("VD-111.01 twenty parallel inserts, moves and deletes against a model, rounds 1 to 500: no number twice, none lost", async (t) => {
  t.diagnostic(await rounds([1, 2, 3, 4, 5]));
});
test("VD-111.01 twenty parallel inserts, moves and deletes against a model, rounds 501 to 1,000: no number twice, none lost", async (t) => {
  t.diagnostic(await rounds([6, 7, 8, 9, 10]));
});

test("VD-111.01 the rule is the table's own: a second row with a number is refused, also by the administrator", async () => {
  const { id } = await Drama.open(99);
  const rule = await s.seed(
    `select contype::text || convalidated as word from pg_constraint
     where conrelid = 'app.episodes'::regclass and pg_get_constraintdef(oid) like 'UNIQUE (drama_id, number)%'`,
  );
  assert.equal(only(rule).word, "utrue");
  const twice =
    "insert into app.episodes (drama_id, owner_id, number) select id, owner_id, 7 from app.dramas where id = $1";
  await assert.rejects(s.seed(twice, [id]), { code: "23505" });
});
