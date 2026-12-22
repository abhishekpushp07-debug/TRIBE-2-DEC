// VD-416 (plan 07): the lines a start of a word is completed from: for each language its most watched titles, the channels of
// its dramas and the words many people typed, the best watched first. The API holds them in memory, so a key costs no search.
import type { PoolClient } from "pg";
import type { Popular } from "./search-popular";

const DRAMAS = 5_000;
const CHANNELS = 1_000;
/** So many dramas behind a word are named: it stands while one of them may be shown. */
const BEHIND = 10;

export interface Line {
  readonly kind: "drama" | "channel" | "word";
  readonly text: string;
  /** Its text as the search compares it (0043). */
  readonly forms: readonly string[];
  /** The line stands while one of these dramas or channels may be shown. */
  readonly about: readonly string[];
}
export interface Ranked extends Line {
  readonly watched: number;
}

const line = (kind: string, text: string, id: string) => `'${kind}' as kind, ${text} as text,
  array(select substr(l, 2) from unnest(tsvector_to_array(s.words)) l where l like '=%') as forms, array[${id}] as about, s.watched::float8`;
/** $1 the language as a word of the search rows. */
const TITLES = `
  select ${line("drama", "d.title", "d.id")} from (
    select drama_id, words, watched from app.search_dramas where words @@ $1::tsquery and not adult order by watched desc, drama_id limit ${DRAMAS}) s
  join app.dramas d on d.id = s.drama_id`;
/** $1 the language: its channels are those with a drama in it. */
const HOMES = `
  select ${line("channel", "c.name", "c.id")} from (
    select h.channel_id, h.words, h.watched from app.search_channels h where exists (select from app.dramas d
      join app.search_dramas x on x.drama_id = d.id where d.channel_id = h.channel_id and d.language = $1 and not x.adult)
    order by h.watched desc, h.channel_id limit ${CHANNELS}) s
  join app.channels c on c.id = s.channel_id`;

/** The titles and channels of one language. A statement for all languages at once came near the worker's 30 seconds. */
export async function namedLines(client: PoolClient, language: string): Promise<Ranked[]> {
  const { rows: titles } = await client.query<Ranked>(TITLES, [`'#${language}'`]);
  const { rows: homes } = await client.query<Ranked>(HOMES, [language]);
  return [...titles, ...homes];
}

const ORDER = ["drama", "channel", "word"];
function before(a: Ranked, b: Ranked): number {
  if (a.watched !== b.watched) return b.watched - a.watched;
  if (a.kind !== b.kind) return ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind);
  return String(a.about[0]) < String(b.about[0]) ? -1 : 1;
}
/** One list, each text in it once. */
export function suggestLines(named: readonly Ranked[], popular: readonly Popular[]): Line[] {
  const words = popular.map(({ text, word, dramas, watched }): Ranked => ({
    kind: "word",
    text,
    forms: [word],
    about: dramas.slice(0, BEHIND),
    watched,
  }));
  const seen = new Set<string>();
  const lines: Line[] = [];
  for (const { kind, text, forms, about } of [...named, ...words].toSorted(before)) {
    if (forms.some((form) => seen.has(form))) continue;
    for (const form of forms) seen.add(form);
    lines.push({ kind, text, forms, about });
  }
  return lines;
}
