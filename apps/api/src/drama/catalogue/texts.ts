// VD-223: every text of a creator goes through one word check. The API makes its normal form, the database decides (0162): a
// draft keeps what was written and waits with its release, what is public keeps its old words until the new ones have passed.
import type { PoolClient } from "pg";
import { readingOf } from "@tribe/policy";
import type { DramaEdit } from "@tribe/validators";
import { type ActorContext, db, withActor } from "../../db";

type Nullable<T> = T | null;
interface Owner {
  readonly kind: "drama" | "episode" | "channel";
  readonly id: string;
}
interface Text extends Owner {
  readonly field: string;
  readonly text: string;
}
/** Words that wait, as their creator reads them. Nobody is told that a text was taken for the gravest kind. */
export interface HeldText {
  field: string;
  reason: string;
  text: string;
}
export const HELD_TEXTS = (id: string): string =>
  `(select coalesce(jsonb_agg(jsonb_build_object('field', t.field, 'reason', case t.reason when 'CHILD' then 'WORD' else t.reason end,
     'text', t.body) order by t.field in ('title', 'name') desc), '[]') from app.text_checks t where t.target_id = ${id} and t.wanted) as held_texts`;

/** Checks texts and answers the ones that did not pass. */
export async function check(
  c: PoolClient,
  language: Nullable<string>,
  texts: readonly Text[],
): Promise<Pick<Text, "id" | "field">[]> {
  if (texts.length === 0) return [];
  const asked = texts.map((text) => ({ ...text, ...readingOf(text.text, language) }));
  const { rows } = await c.query<Text>("select id, field from app.check_texts($1, $2)", [
    language,
    JSON.stringify(asked),
  ]);
  return rows;
}

/** A body without the texts that wait: what may stand in public now. */
export async function passed(
  c: PoolClient,
  { language, ...owner }: Owner & { readonly language: Nullable<string> },
  body: object,
): Promise<object> {
  const members: [string, unknown][] = Object.entries(body);
  const texts = members.flatMap(([field, text]) =>
    ["title", "synopsis", "name", "bio"].includes(field) && typeof text === "string"
      ? [{ ...owner, field, text }]
      : [],
  );
  const held = new Set((await check(c, language, texts)).map((text) => text.field));
  return Object.fromEntries(members.filter(([field]) => !held.has(field)));
}

interface Words {
  readonly id: string;
  readonly title: string;
  readonly synopsis: string;
  readonly language: string;
  readonly state: string;
}
/** What an edit may write: a public drama keeps its words until the new ones have passed. Another language asks for all again. */
export async function fit(c: PoolClient, drama: Words, body: DramaEdit): Promise<object> {
  const { id, title, synopsis, state } = drama;
  const { language = drama.language } = body;
  const about = { kind: "drama", id, language } as const;
  if (language === drama.language) {
    const kept = await passed(c, about, body);
    return state === "published" ? kept : body;
  }
  const slots = await c.query<Text>(
    "select kind, id, field, body as text from app.texts where drama_id = $1 and kind = 'episode' and body <> ''",
    [id],
  );
  await passed(c, about, { title, synopsis, ...body });
  await check(c, language, slots.rows);
  return body;
}

const UNREAD = `select t.kind, t.id, t.field, t.body as text, t.language from app.texts t
  where t.drama_id = $1 and t.owner_id = (select app.me()) and t.gates and t.body <> '' and case when $2::int is null then t.kind = 'drama' else t.number between $2 and $3 end
    and not exists (select from app.text_checks x where x.target_id = t.id and x.field = t.field and x.sha256 = app.text_sum(t.language, t.body)
      and (x.staff_id is not null or x.edition = app.words_edition()))`;
/**
 * Before a release: what no check has read with today's lists is read now, in a transaction of its own, so that what it finds
 * is still there when the release was refused.
 */
export async function readAgain(
  actor: ActorContext,
  drama: string,
  range: { from: number; to: number } | null = null,
): Promise<void> {
  await withActor(db(), actor, async (c) => {
    const found = await c.query<Text & { language: string }>(UNREAD, [
      drama,
      range?.from,
      range?.to,
    ]);
    await check(c, found.rows[0]?.language ?? null, found.rows);
  });
}
