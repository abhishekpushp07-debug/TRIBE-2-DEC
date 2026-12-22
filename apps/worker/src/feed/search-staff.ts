// VD-417.12 (plan 07): the words with which people found nothing. Until there is a page of numbers (phase 9) an operator asks
// for them from ops.ts.
import { signOf } from "@tribe/policy";
import { type Desk, inWorker } from "./tx";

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
