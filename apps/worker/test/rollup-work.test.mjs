// VD-507: how much work a step of the count job does. The planner knows nothing of the records it reads, so a join that is right for
// ten of them may read ten thousand all over again for each one; this counts how often each part of its statements ran.
import assert from "node:assert/strict";
import { test } from "node:test";
import { creator, days, ep, event, now } from "../../../db/test/roll-lab.ts";
import { built, newDrama, uuid, worker } from "../../../db/test/drama-lab.ts";

const { roll } = await built("apps/worker/dist/src/watch/rollup.js");

/** @typedef {{ "Actual Loops": number, Plans?: Plan[] }} Plan */
/** How often the busiest part of a statement ran. @type {(plan: Plan) => number} */
const busiest = (plan) => Math.max(plan["Actual Loops"], ...(plan.Plans ?? []).map(busiest));

/** The worker's connections, on which every statement that counts also writes down its busiest part. @param {number[]} runs */
const watched = (runs) => ({
  connect: async () => {
    const c = await worker.connect();
    /** @type {(sql: string | { text: string }, values?: unknown[]) => Promise<{ rows: any[] }>} */
    const query = async (sql, values) => {
      if (typeof sql !== "string" || !sql.trimStart().startsWith("with raw"))
        return c.query(sql, values);
      const { rows } = await c.query(`explain (analyze, format json) ${sql}`, values);
      runs.push(busiest(rows[0]["QUERY PLAN"][0].Plan));
      return { rows: [] };
    };
    const release = (/** @type {boolean} */ broken) => {
      c.release(broken);
    };
    return { query, release };
  },
});

test("VD-507 a step does its work once for each record, however many episodes the records name", async () => {
  now.drama = await newDrama(creator.id, { released: 300 });
  const viewer = uuid(); // one viewer, so all of it is one step
  for (let number = 1; number <= 300; number++) await event({ viewer, episode: ep(number) });
  /** @type {number[]} */
  const runs = [];
  let more = true;
  while (more) more = await roll(watched(runs), "w-roll");
  assert.equal((await days()).length, 300);
  assert.ok(Math.max(...runs) <= 2 * 300, `a part of a statement ran ${Math.max(...runs)} times`);
});
