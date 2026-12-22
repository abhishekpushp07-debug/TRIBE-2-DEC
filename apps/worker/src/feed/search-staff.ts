// VD-419.06, VD-417.12 (plan 07): what staff do with typed words. Until staff have a login of their own (VD-721) an operator
// runs both from ops.ts.
import { signOf } from "@tribe/policy";
import { type Desk, inWorker } from "./tx";

interface TakeOut {
  readonly text: string;
  readonly by: string;
  readonly reason: string;
}
/** Out of both lists, in every spelling and language, from the next answer on. One line of the log for each. */
export function takeOut(desk: Desk, { text, by, reason }: TakeOut): Promise<void> {
  return inWorker(desk, async (client) => {
    await client.query(
      `insert into app.words_out (word, typed, by_ref, reason) values (app.search_key($1), $1, $2, $3)
       on conflict (word) do update set typed = excluded.typed, by_ref = excluded.by_ref, reason = excluded.reason, at = now()`,
      [text, by, reason],
    );
    await client.query(
      `insert into app.audit_log (actor_kind, actor_ref, action, subject, detail)
       values ('operator', $2, 'word.take_out', $1, jsonb_build_object('reason', $3::text))`,
      [text, by, reason],
    );
  });
}

export interface EmptyWord {
  readonly word: string;
  readonly people: number;
}
const EMPTY = `
  select (array_agg(typed order by empty desc, day desc))[1] as word, sum(empty)::int as people from app.search_counts
  where language = $1 and empty > 0 and day > (now() at time zone 'Asia/Kolkata')::date - 7 group by word
  order by people desc, 1 limit 200`;
const SHOWN = 100;
/** The words of the week for which people found nothing, by how many. A word of fewer than 3 in a day is nobody's business. */
export async function emptyWords(desk: Desk, language: string): Promise<EmptyWord[]> {
  const { rows } = await inWorker(desk, (client) => client.query<EmptyWord>(EMPTY, [language]));
  return rows.filter(({ word }) => signOf(word) === null).slice(0, SHOWN);
}
