// Many named people at once, and their comments through the API: ten from each, as the limit of a minute allows (VD-516).
import assert from "node:assert/strict";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { Person, World } from "./social-world.ts";

export const many = <T>(length: number, make: (n: number) => T): T[] =>
  Array.from({ length }, (_, n) => make(n));
/** The entries of a list, over and over. */
export const pick = (list: readonly string[], n: number): string => list[n % list.length] ?? "";

/** Changes rows past the triggers: to fill a table, or to move a clock. */
export async function past<T extends object>(w: World, sql: string, args: unknown[]): Promise<T[]> {
  await w.admin.query("set session_replication_role = replica");
  const { rows } = await w.admin.query<T>(sql, args);
  await w.admin.query("set session_replication_role = origin");
  return rows;
}

const PEOPLE = `with people as (select gen_random_uuid() as id, hash, n from unnest($1::bytea[]) with ordinality t (hash, n)),
    accounts as (insert into app.accounts (id) select id from people),
    epochs as (insert into app.session_epochs (actor_id, epoch) select id, 1 from people),
    names as (insert into app.channels (owner_id, name) select id, 'Viewer' from people),
    live as (insert into app.sessions (account_id, generation, token_hash, device_hash, expires_at)
      select id, 1, hash, sha256(uuid_send(id)), now() + interval '1 day' from people returning id, account_id)
  select p.id, l.id as session from people p join live l on l.account_id = p.id order by p.n`;
/** People with a public name and an open session. */
export async function crowd(w: World, count: number): Promise<Person[]> {
  const tokens = many(count, () => randomBytes(32).toString("base64url"));
  const hashes = tokens.map((token) => createHash("sha256").update(token).digest());
  const rows = await past<{ id: string; session: string }>(w, PEOPLE, [hashes]);
  return rows.map((row, at) => ({ ...row, token: pick(tokens, at) }));
}

/** Runs the jobs, so many at a time. */
export async function together(
  jobs: readonly (() => Promise<unknown>)[],
  width = 8,
): Promise<void> {
  const waiting = jobs.values();
  const hand = async () => {
    for (const job of waiting) await job();
  };
  await Promise.all(many(width, hand));
}

export interface Line {
  who: Person;
  episode: string;
  id: string;
  text: string;
}
/** Each of `people` says ten of the texts, in their order. */
export const lines = (
  people: readonly Person[],
  episode: string,
  texts: readonly string[],
): Line[] =>
  texts.map((text, at) => {
    const who = people[Math.floor(at / 10)];
    assert.ok(who, "ten texts for each person");
    return { who, episode, id: randomUUID(), text };
  });

/** Sends them: one after the other for one person, many people at once. Every one is taken. */
export async function send(w: World, said: readonly Line[], width = 8): Promise<void> {
  const own = [...Map.groupBy(said, ({ who }) => who.id).values()];
  const speak = async (list: readonly Line[]) => {
    for (const { who, episode, id, text } of list) {
      const sent = await w.call(`POST /api/v1/episodes/${episode}/comments`, who, { id, text });
      assert.equal(sent.status, 200, sent.text);
    }
  };
  await together(
    own.map((list) => () => speak(list)),
    width,
  );
}

export interface Judged {
  id: string;
  text: string;
  state: string;
  reason: string | null;
}
/** What the database made of them, in their order. */
export async function verdicts(w: World, said: readonly Line[]): Promise<Judged[]> {
  const ids = said.map(({ id }) => id);
  const { rows } = await w.admin.query<Judged>(
    `select c.id, c.body as text, c.state, c.reason from app.comments c
      where c.id = any ($1::uuid[]) order by array_position($1::uuid[], c.id)`,
    [ids],
  );
  assert.equal(rows.length, said.length, "none is lost");
  return rows;
}
/** How many wait for each reason, and how many are shown. */
export function tally(list: readonly Judged[]): Record<string, number> {
  const groups = Map.groupBy(list, ({ reason }) => reason ?? "shown");
  return Object.fromEntries([...groups].map(([reason, all]) => [reason, all.length]));
}

/** Sends the texts from as many new people as they need, and says what became of each. */
export async function judged(
  w: World,
  episode: string,
  texts: readonly string[],
): Promise<Judged[]> {
  const people = await crowd(w, Math.ceil(texts.length / 10));
  const said = lines(people, episode, texts);
  await send(w, said);
  return await verdicts(w, said);
}
