// VD-416.05, VD-416.06, VD-419 (plan 07): the words many different people typed, and which of them may be shown: words of a
// public title, channel or genre with dramas behind them, never a number, an address, a blocked word or one staff took out.
import { plain, signOf } from "@tribe/policy";
import { GENRE_WORDS, LANGUAGE_WORDS } from "@tribe/validators";
import type { PoolClient } from "pg";

export interface Popular {
  /** Its most usual spelling. */
  readonly text: string;
  /** Its key (0043), one for all spellings. */
  readonly word: string;
  readonly today: number;
  readonly yesterday: number;
  /** The dramas a search for it shows now, the most watched first, up to 50. */
  readonly dramas: readonly string[];
  readonly watched: number;
}
type Typed = Pick<Popular, "text" | "word" | "today" | "yesterday">;

const PEOPLE = 50;
const WORDS = 500;
/**
 * $1 the language, $2 the India day. A word is in when 50 different people typed it in the 7 days up to today. The counts
 * tell that at once for most; the marks are asked about the others that can have so many. Days of fewer than 3 are not counted.
 */
const TYPED = `
  with week as (
    select word, (array_agg(typed order by people desc, day desc))[1] as text, max(people) as most, sum(people)::int + 2 * (7 - count(*)) as atmost,
      coalesce(sum(people) filter (where day = $2), 0)::int as today, coalesce(sum(people) filter (where day = $2::date - 1), 0)::int as yesterday
    from app.search_counts where language = $1 and day between $2::date - 6 and $2 group by word)
  select text, word, today, yesterday from week w
  where (most >= ${PEOPLE} or (atmost >= ${PEOPLE} and ${PEOPLE} <= (select count(distinct m.person) from app.search_marks m
      where m.day = any (array(select $2::date - n from generate_series(0, 6) n)) and m.language = $1 and m.word = w.word)))
    and not app.word_is_out(word)
  order by today + yesterday desc, atmost desc, word limit ${WORDS}`;
/** $1 where one name must hold all the words, $2 where a search finds them. Only what may stand in a list stays. */
const BEHIND = `
  select b.place, b.watched::float8 as watched, array(select e.id from unnest(b.dramas) with ordinality as spot (id, n)
    join app.eligible_dramas e on e.id = spot.id and e.rating <> 'UA16' order by spot.n) as dramas
  from app.words_behind($1::text[]::tsquery[], $2::text[]::tsquery[], 50) b where b.named`;

const quoted = (word: string) => word.replaceAll("\\", "\\\\").replaceAll("'", "''");
const MAIL = /\b(?:gmail|yahoo|hotmail|outlook|rediff|rediffmail|icloud|protonmail)\b/u;
const digits = (text: string) => Array.from(text.matchAll(/\p{Nd}/gu)).length;

/** Decides what is never shown, whoever typed it. */
export class Judge {
  private readonly blocked: readonly { word: string; key: string }[];
  /** The key of a genre or language word, and the filter it stands for. */
  private readonly filters: ReadonlyMap<string, string>;
  private constructor(blocked: Judge["blocked"], filters: Judge["filters"]) {
    this.blocked = blocked;
    this.filters = filters;
  }

  static async open(client: PoolClient): Promise<Judge> {
    const { rows: blocked } = await client.query<{ word: string; key: string }>(
      "select word, app.search_key(typed) as key from app.words where owner_id is null and category <> 'child'",
    );
    const spelled = Object.entries({ ...GENRE_WORDS, ...LANGUAGE_WORDS }).flatMap(
      ([filter, words]) => words.split(" ").map((word) => ({ filter, word })),
    );
    const { rows: keys } = await client.query<{ filter: string; key: string }>(
      "select filter, app.search_key(word) as key from json_to_recordset($1) as x (filter text, word text)",
      [JSON.stringify(spelled)],
    );
    return new Judge(blocked, new Map(keys.map(({ filter, key }) => [key, filter])));
  }

  allows({ text, word }: Typed): boolean {
    const isPersonal = digits(text) > 5 || MAIL.test(text) || signOf(text) !== null;
    if (isPersonal || word.length < 3) return false;
    // A blocked word by its letters, by its sound, and by its sound when it is typed in pieces.
    const [form, key] = [plain(text), ` ${word} ${word.replaceAll(" ", "")} `];
    return !this.blocked.some(
      (bad) => form.includes(` ${bad.word} `) || key.includes(` ${bad.key} `),
    );
  }
  /** Where the words must stand together, and where a search finds them. */
  asks({ word }: Typed): [string, string] {
    const words = word.split(" ").map(quoted);
    const named = words.map((one) => `'${one}'`).join(" & ");
    const found = words.map((one) => `('${one}' | '*${one}')`).join(" & ");
    const filter = this.filters.get(word);
    const either = (query: string) => (filter === undefined ? query : `(${query}) | '#${filter}'`);
    return [either(named), either(found)];
  }
}

interface Behind {
  readonly place: number;
  readonly watched: number;
  readonly dramas: string[];
}
/** The popular words of one language that may be shown, the most typed first, each with the dramas behind it. */
export async function popularWords(
  client: PoolClient,
  judge: Judge,
  [language, day]: readonly [string, string],
): Promise<Popular[]> {
  const { rows } = await client.query<Typed>(TYPED, [language, day]);
  const typed = rows.filter((one) => judge.allows(one));
  if (typed.length === 0) return [];
  const asks = typed.map((one) => judge.asks(one));
  const values = [asks.map(([named]) => named), asks.map(([, found]) => found)];
  const { rows: behind } = await client.query<Behind>(BEHIND, values);
  const found = new Map(behind.map((one) => [one.place, one]));
  return typed.flatMap((one, i) => {
    const { dramas = [], watched = 0 } = found.get(i + 1) ?? {};
    return dramas.length === 0 ? [] : [{ ...one, dramas, watched }];
  });
}
