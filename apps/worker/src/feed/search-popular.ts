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
/** So many are wanted for a language, and so many of the most typed are looked at for them: names and other words that may
 * not be shown, or with no drama behind them, take no place from the others. */
const WORDS = 500;
const TRIED = 10_000;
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
  order by today + yesterday desc, atmost desc, word limit ${TRIED}`;
/** $1 where one name must hold all the words, $2 where a search finds them. Only what may stand in a list stays. */
const BEHIND = `
  select b.place, b.watched::float8 as watched, array(select e.id from unnest(b.dramas) with ordinality as spot (id, n)
    join app.eligible_dramas e on e.id = spot.id and e.rating <> 'UA16' order by spot.n) as dramas
  from app.words_behind($1::text[]::tsquery[], $2::text[]::tsquery[], 50) b where b.named order by b.place`;

const quoted = (word: string) => word.replaceAll("\\", "\\\\").replaceAll("'", "''");
const MAIL = /\b(?:gmail|yahoo|hotmail|outlook|rediff|rediffmail|icloud|protonmail)\b/u;
const digits = (text: string) => Array.from(text.matchAll(/\p{Nd}/gu)).length;
const PIECE = /[\p{L}\p{M}\p{N}]+/gu;
/** No title has more words, and in so many the blocked ones are still found quickly. */
const PIECES = 12;
const STRETCHED = /(\P{M}\p{M}*|\p{M})\1+/gu;
/** An "a" between two consonants: Hindi leaves it unwritten, so no form can tell whether it is spoken. */
const SILENT = /(?<=[^aeiou])a(?=[^aeiou])/gu;
/** The normal forms (VD-516) of some words written as one, as typed and with each letter once. */
function asOne(words: readonly string[]): string[] {
  const text = words.join("");
  const forms = [text, text.replace(STRETCHED, "$1")].map(plain).join("");
  return forms.replace(SILENT, "").trim().split(/ +/u);
}

/** Decides what is never shown, whoever typed it. */
export class Judge {
  /** Each blocked word written as one, by its letters and by its sound. */
  private readonly blocked: ReadonlySet<string>;
  private readonly longest: number;
  /** The key of a genre or language word, and the filter it stands for. */
  private readonly filters: ReadonlyMap<string, string>;
  private constructor(blocked: readonly string[], filters: Judge["filters"]) {
    this.blocked = new Set(blocked.flatMap((word) => asOne(word.split(" "))));
    this.longest = Math.max(...Array.from(this.blocked, (word) => word.length));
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
    return new Judge(
      blocked.flatMap(({ word, key }) => [word, key]),
      new Map(keys.map(({ filter, key }) => [key, filter])),
    );
  }

  allows({ text, word }: Typed): boolean {
    if (digits(text) > 5 || MAIL.test(text) || signOf(text) !== null) return false;
    return word.length > 2 && !this.holds(text) && !this.holds(word);
  }
  /** Whether a blocked word may stand in it, also in pieces: neighbours are read as one until that is too long for any. */
  private holds(text: string): boolean {
    const pieces = text.match(PIECE) ?? [];
    if (pieces.length > PIECES) return true;
    return pieces.some((_, from) => {
      for (let to = from + 1; to <= pieces.length; to += 1) {
        const forms = asOne(pieces.slice(from, to));
        if (forms.some((form) => this.blocked.has(form))) return true;
        if (forms.every((form) => form.length > this.longest)) return false;
      }
      return false;
    });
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
/** Those of the words with dramas behind them. */
async function behind(client: PoolClient, judge: Judge, typed: readonly Typed[]) {
  const asks = typed.map((one) => judge.asks(one));
  const values = [asks.map(([named]) => named), asks.map(([, found]) => found)];
  const { rows } = await client.query<Behind>(BEHIND, values);
  return rows.flatMap(({ place, dramas, watched }): Popular[] => {
    const one = typed[place - 1];
    return one && dramas.length > 0 ? [{ ...one, dramas, watched }] : [];
  });
}
/** The popular words of one language that may be shown, the most typed first, each with the dramas behind it. */
export async function popularWords(
  client: PoolClient,
  judge: Judge,
  [language, day]: readonly [string, string],
): Promise<Popular[]> {
  const { rows } = await client.query<Typed>(TYPED, [language, day]);
  const typed = rows.filter((one) => judge.allows(one));
  const found: Popular[] = [];
  for (let from = 0; from < typed.length && found.length < WORDS; from += WORDS)
    found.push(...(await behind(client, judge, typed.slice(from, from + WORDS))));
  return found;
}
