// A clock for one disposable database. Every now() in it, those in defaults, policies and functions too, answers a moment that
// the test chose. The cluster's administrator alone can do this, and only a test's own copy is changed.
import type { Lab } from "./safety-kit.ts";

export interface DatabaseClock {
  /** From this moment on time runs as usual. */
  set: (at: Date) => Promise<void>;
  /** It stays this moment until the next call. */
  stop: (at: Date) => Promise<void>;
}
const CHANGE = [
  "create schema test_clock",
  "create table test_clock.hand (still timestamptz, ahead interval not null default '0')",
  "insert into test_clock.hand default values",
  `create function test_clock.now() returns timestamptz language plpgsql stable security definer set search_path = '' as
     $$ begin return (select coalesce(h.still, transaction_timestamp() + h.ahead) from test_clock.hand h); end $$`,
  "grant usage on schema test_clock to public",
  "create or replace function pg_catalog.now() returns timestamptz language sql stable as 'select test_clock.now()'",
];
/** Call it before anything else uses the database: a plan that was made earlier keeps the old clock. */
export async function databaseClock(db: Lab): Promise<DatabaseClock> {
  for (const sql of CHANGE) await db.admin(sql);
  const move = async (hand: string, at: Date): Promise<void> => {
    await db.admin(`update test_clock.hand set ${hand}`, [at]);
  };
  return {
    set: (at) => move("still = null, ahead = $1::timestamptz - clock_timestamp()", at),
    stop: (at) => move("still = $1", at),
  };
}
/** A moment in India: "2027-02-28 23:58". */
export const inIndia = (text: string): Date => new Date(`${text.replace(" ", "T")}:00+05:30`);
