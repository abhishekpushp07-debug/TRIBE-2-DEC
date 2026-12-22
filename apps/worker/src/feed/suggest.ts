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

const formsOf = (words: string) =>
  `array(select substr(l, 2) from unnest(tsvector_to_array(${words})) l where l like '=%')`;
const LINES = `
  select language, json_agg(json_build_object('kind', kind, 'text', text, 'forms', forms, 'about', array[id], 'watched', watched)) as lines from (
    select language, 'drama' as kind, title as text, ${formsOf("words")} as forms, id, watched from (
      select d.language, d.id, d.title, s.words, s.watched, row_number() over (partition by d.language order by s.watched desc, d.id) as place
      from app.search_dramas s join app.dramas d on d.id = s.drama_id where not s.adult) best where place <= ${DRAMAS}
    union all
    select language, 'channel', c.name, ${formsOf("s.words")}, c.id, best.watched from (
      select d.language, d.channel_id, sum(s.watched)::bigint as watched,
        row_number() over (partition by d.language order by sum(s.watched) desc, d.channel_id) as place
      from app.search_dramas s join app.dramas d on d.id = s.drama_id where not s.adult group by d.language, d.channel_id) best
    join app.channels c on c.id = best.channel_id join app.search_channels s on s.channel_id = c.id where place <= ${CHANNELS}) line
  group by language`;

/** The titles and channels of every language. */
export async function namedLines(client: PoolClient): Promise<ReadonlyMap<string, Ranked[]>> {
  const { rows } = await client.query<{ language: string; lines: Ranked[] }>(LINES);
  return new Map(rows.map(({ language, lines }) => [language, lines]));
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
