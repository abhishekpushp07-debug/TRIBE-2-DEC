// The maintenance loop as it is deployed, for the tests that wait for it.
import assert from "node:assert/strict";
import { setTimeout as pause } from "node:timers/promises";
import { Pool } from "pg";
import { uploadSweep } from "../src/drama/uploads/sweep";
import { startApi, type Api } from "./harness";
import type { Studio } from "./studio";

/** Moves these uploads past their end and past the last signed address. */
export const DEAD =
  "update app.media_assets set expires_at = now() - interval '16 minutes' where id = any ($1)";
/** Only the real entry point runs the loop. */
export const program = (world: Studio): Promise<Api> => {
  const env = { ...world.door.env, DATABASE_URL: world.db.urls.app_user };
  return startApi({ ...env, API_ENABLE_TEST_PROBE: "0" });
};
/** How many uploads are so, by a condition in SQL. */
export async function count(world: Studio, what: string, ids?: string[]): Promise<number> {
  const sql = `select from app.media_assets where ${what} and ($1::uuid[] is null or id = any ($1))`;
  return (await world.admin.query(sql, [ids])).rowCount ?? 0;
}
export const cleared = (world: Studio): Promise<number> => count(world, "cleared_at is not null");
/** Runs this many programs until `more` uploads have left the store, and gives their logs. */
export async function sweep(world: Studio, programs: number, more: number): Promise<string> {
  const wanted = (await cleared(world)) + more;
  const apis = await Promise.all(Array.from({ length: programs }, () => program(world)));
  try {
    for (let i = 0; i < 300 && (await cleared(world)) !== wanted; i++) await pause(50);
    assert.equal(await cleared(world), wanted);
  } finally {
    await Promise.all(apis.map((api) => api.stop()));
  }
  return apis.flatMap((api) => api.logs).join("\n");
}
/** So many rounds at once, without the loop's own pace. */
export async function rounds(world: Studio, count: number): Promise<void> {
  const pool = new Pool({ connectionString: world.db.urls.app_user, max: 4 });
  const round = uploadSweep(pool, world.store);
  await Promise.all(Array.from({ length: count }, round));
  await pool.end();
}
