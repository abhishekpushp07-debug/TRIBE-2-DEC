// What the Studio's bulk commands share: who may give them, how a wrong row is named, and how things were before the last one.
import type { Request } from "express";
import type { PoolClient } from "pg";
import type { ErrorCode } from "@tribe/policy";
import { type Issue, validate } from "@tribe/validators";
import { Refused } from "../catalogue/reply";
import { type Drama, openDrama } from "../catalogue/rows";
import { check } from "../catalogue/texts";
import { mayStudio } from "./rights";

/** The drama, locked, if the caller may do `wanted` in its channel. */
export async function openFor(c: PoolClient, id: string, wanted: string): Promise<Drama> {
  const drama = await openDrama(c, id);
  const of = "select channel_id from app.dramas where id = $1";
  const [row] = (await c.query<{ channel_id: string }>(of, [id])).rows;
  if (!row || !(await mayStudio(c, row.channel_id, wanted))) throw new Refused("FORBIDDEN");
  return drama;
}

/** Several dramas, always locked in the order of their ids, so that no two commands wait for each other. */
export async function openAll(
  c: PoolClient,
  ids: readonly string[],
  wanted: string,
): Promise<Drama[]> {
  const [first, ...rest] = ids.toSorted();
  if (first === undefined) return [];
  const drama = await openFor(c, first, wanted);
  return [drama, ...(await openAll(c, rest, wanted))];
}

/** A wrong field of a list is named by its row from 1, the way the screen counts them. */
function named({ path, code }: Issue): object {
  const [, place, field] = path.split(".");
  if (place === undefined) return { path, code };
  const long = code === "too_big" && (field === "title" || field === "synopsis");
  return { path, code: long ? `${field.toUpperCase()}_TOO_LONG` : code, row: Number(place) + 1 };
}
export function rowsOf<T>(schema: Parameters<typeof validate<T>>[0], req: Request): T {
  const result = validate(schema, req.body);
  if (result.ok) return result.value;
  throw new Refused("VALIDATION_FAILED", { issues: result.issues.map(named) });
}

/** All or none: the rows that stop a command are named, and nothing of it happens. */
export function refuse(code: ErrorCode, rows: readonly object[]): void {
  if (rows.length > 0) throw new Refused(code, { rows });
}

const WORDS = "title, season, synopsis, language";
const TERMS = "genres, next_drama_id, state";
/** What one save changes in many rows. The same statement carries it back. */
const WRITE = {
  // A season never goes back along the numbers, so it returns with its neighbours: also in an episode that was changed since, while
  // it is the one the edit `gave`. That episode keeps its words, and its id is not in the answer.
  episodes: `update app.episodes t set (${WORDS}) = (select ${WORDS} from jsonb_populate_record(t,
      case when t.revision = x.revision then x.edit else jsonb_build_object('season', x.edit -> 'season') end))
    from (select edit, (edit ->> 'id')::uuid as id, (edit ->> 'revision')::int as revision, (edit ->> 'gave')::int as gave
      from jsonb_array_elements($1::jsonb) edit) x
    where t.id = x.id and (t.revision = x.revision or t.season = x.gave and t.state <> 'removed')
    returning case when old.revision = x.revision then t.id end as id`,
  dramas: `update app.dramas t set (${TERMS}) = (select ${TERMS} from jsonb_populate_record(t, x.edit))
    from jsonb_array_elements($1::jsonb) x (edit)
    where t.id = (x.edit ->> 'id')::uuid and t.revision = (x.edit ->> 'revision')::int returning t.id`,
  // Open or closed: whoever changed it since made it what it was before.
  comments: `insert into app.comment_rules (drama_id, closed)
    select r.id, r.closed from jsonb_to_recordset($1::jsonb) r (id uuid, closed boolean)
    on conflict (drama_id) do update set closed = excluded.closed returning drama_id as id`,
} as const;
export type Kind = keyof typeof WRITE;
interface Row {
  readonly id: string;
}
interface Text extends Row {
  kind: "episode";
  field: string;
  text: string;
  state: string;
  language: string;
}
const TEXTS = `select 'episode' as kind, e.id, f.field, f.text, e.state, d.language
  from jsonb_to_recordset($1::jsonb) x (id uuid, revision integer, title text, synopsis text)
  join app.episodes e using (id, revision) join app.dramas d on d.id = e.drama_id
  cross join lateral (values ('title', x.title), ('synopsis', x.synopsis)) f (field, text)
  where f.text is not null order by e.number for no key update of e`;
/**
 * The words of a save go through the one word check (VD-223), and so do those that its undo brings back: what waited there
 * waits no more. An episode that is out keeps its words until the new ones have passed.
 */
async function checked(c: PoolClient, rows: readonly Row[]): Promise<readonly object[]> {
  const { rows: texts } = await c.query<Text>(TEXTS, [JSON.stringify(rows)]);
  const held = await check(c, texts[0]?.language ?? null, texts);
  const out = new Set(texts.filter(({ state }) => state === "published").map(({ id }) => id));
  const stay = new Set(held.filter(({ id }) => out.has(id)).map(({ id, field }) => id + field));
  return rows.map((row) =>
    Object.fromEntries(Object.entries(row).filter(([field]) => !stay.has(row.id + field))),
  );
}
/** Writes the members that each row names, where its revision is still the row's, and says which rows that were. */
export async function put(
  c: PoolClient,
  kind: Kind,
  rows: readonly Row[],
): Promise<Set<string | null>> {
  const wanted = kind === "episodes" ? await checked(c, rows) : rows;
  const done = await c.query<{ id: string | null }>(WRITE[kind], [JSON.stringify(wanted)]);
  return new Set(done.rows.map(({ id }) => id));
}

/** How things were before an edit. A row's revision is the one the edit gave it, so a later change shows. */
export interface Before {
  readonly wanted: string;
  readonly dramas: readonly string[];
  readonly rows: readonly { id: string; number?: number; title: string; revision: number }[];
}
/** Keeps how things were before this edit, or the last form; what was kept of its kind before is gone. */
export async function remember(
  c: PoolClient,
  kind: Kind | "form",
  what: object,
): Promise<{ id: string }> {
  const kept = await c.query<{ id: string }>(
    `insert into app.studio_memory (account_id, kind, body) values ((select app.me()), $1, $2)
     on conflict (account_id, kind) do update set (id, body, stayed, at) = (excluded.id, excluded.body, null, excluded.at)
     returning id`,
    [kind, JSON.stringify(what)],
  );
  const [row] = kept.rows;
  if (!row) throw new Error("nothing was kept");
  return row;
}
export interface Undo {
  id: string;
  until: Date;
}
/** The way back from an edit, while it is the last one of its kind and nobody took it. */
export async function wayBack(c: PoolClient, edit: string | undefined): Promise<Undo | null> {
  const found = await c.query<Undo>(
    `select id, at + interval '10 minutes' as until from app.studio_memory
     where id = $1 and account_id = (select app.me()) and stayed is null`,
    [edit],
  );
  return found.rows[0] ?? null;
}
