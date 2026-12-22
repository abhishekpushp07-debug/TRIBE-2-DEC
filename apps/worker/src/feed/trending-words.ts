// VD-419, VD-416 (plan 07): counts the marks of the last days and writes the two lists of words of every language. Counting
// reads the marks in one go and nobody waits for it: a search only ever adds a row of its own.
import { LANGUAGES } from "@tribe/validators";
import type { PoolClient } from "pg";
import { Judge, type Popular, popularWords } from "./search-popular";
import { type Ranked, namedLines, suggestLines } from "./suggest";
import { type Desk, inWorker } from "./tx";

/** People in a day, dramas behind the word, and lines kept: ten are shown, the others stand in when one leaves. */
const PEOPLE = 100;
const DRAMAS = 3;
const LINES = 20;
const WEEK = 7;

const HOUR_MS = 3_600_000;
const INDIA_MS = 5.5 * HOUR_MS;
/** The day in India, and how much of it is over. */
function india(now: Date): { day: string; over: number } {
  const there = new Date(now.getTime() + INDIA_MS);
  const day = there.toISOString().slice(0, 10);
  return { day, over: (there.getTime() - Date.parse(day)) / (24 * HOUR_MS) };
}

/** Marks and counts are kept for 8 days, today among them. */
export async function turnMarks(desk: Desk, now: Date): Promise<void> {
  const values = [india(now).day, WEEK];
  await inWorker(desk, (client) =>
    client.query("select app.drop_marks($1::date - $2::int)", values),
  );
}

/** $1 the day. A day without news writes nothing. */
const COUNT = `
  insert into app.search_counts (day, language, word, typed, people, empty)
  select $1::date, m.language, m.word, (select few.typed from (select x.typed from app.search_marks x
      where x.day = $1 and x.language = m.language and x.word = m.word limit 1000) few group by few.typed order by count(*) desc, few.typed limit 1), m.people, m.empty
  from (select language, word, count(*)::int as people, count(*) filter (where empty)::int as empty from app.search_marks
    where day = $1 and slot = app.mark_slot($1) group by language, word having count(*) >= 3) m
  left join app.search_counts c on (c.day, c.language, c.word) = ($1, m.language, m.word) where c.people is distinct from m.people
  on conflict (day, language, word) do update set (typed, people, empty) = (excluded.typed, excluded.people, excluded.empty)`;
async function count(desk: Desk, today: string, days: number): Promise<void> {
  for (let ago = 0; ago < days; ago += 1) {
    const day = new Date(Date.parse(today) - ago * 24 * HOUR_MS).toISOString().slice(0, 10);
    await inWorker(desk, (client) => client.query(COUNT, [day]));
  }
}

/** By the people of the last 24 hours: today's, and yesterday's for the part of the day that is still to come. */
function trendingLines(popular: readonly Popular[], over: number): object[] {
  const score = ({ today, yesterday }: Popular) => today + yesterday * (1 - over);
  const before = (a: Popular, b: Popular) =>
    score(a) === score(b) ? Number(a.word > b.word) - 0.5 : score(b) - score(a);
  return popular
    .filter((one) => Math.max(one.today, one.yesterday) >= PEOPLE && one.dramas.length >= DRAMAS)
    .toSorted(before)
    .slice(0, LINES)
    .map(({ text, word, today, yesterday, dramas }) => ({
      text,
      word,
      rising: today > 2 * yesterday * over,
      about: dramas,
    }));
}

const SAVE = `insert into app.word_lists as l (kind, language, made_at, lines) values ($1, $2, $3, $4)
  on conflict (kind, language) do update set made_at = excluded.made_at, lines = excluded.lines
  where l.kind <> 'suggest' or l.lines <> excluded.lines`;
const LOCK = "select pg_try_advisory_xact_lock(hashtext('app.word_lists')) as mine";
const NAMED =
  "select lines from app.word_lists where kind = 'named' and language = $1 and made_at > $2";

/** How far back the marks are counted, and how old the titles and channels in the suggestions may be. */
export interface Extent {
  readonly days: number;
  readonly namedMs: number;
}
const EVERYTHING: Extent = { days: WEEK, namedMs: 0 };
/** Marks still come for yesterday; and viewers, by which titles stand, are counted once an hour. */
export const NEWS: Extent = { days: 2, namedMs: HOUR_MS };

class Lists {
  private readonly client: PoolClient;
  private readonly now: Date;
  constructor(client: PoolClient, now: Date) {
    this.client = client;
    this.now = now;
  }
  /** Writes one list; answers whether it changed. */
  async save(kind: string, language: string, lines: readonly object[]): Promise<number> {
    const values = [kind, language, this.now, JSON.stringify(lines)];
    return (await this.client.query(SAVE, values)).rowCount ?? 0;
  }
  /** The titles and channels, read again when they are older than `ms`. */
  async named(language: string, ms: number): Promise<readonly Ranked[]> {
    const since = new Date(this.now.getTime() - ms);
    const { rows } = await this.client.query<{ lines: Ranked[] }>(NAMED, [language, since]);
    if (rows[0]) return rows[0].lines;
    const lines = await namedLines(this.client, language);
    await this.save("named", language, lines);
    return lines;
  }
}

/** The lists of one language, in a transaction of their own; none while another worker writes. */
async function write(client: PoolClient, now: Date, of: Extent & { language: string }) {
  const { rows } = await client.query<{ mine: boolean }>(LOCK);
  if (rows[0]?.mine !== true) return 0;
  const { day, over } = india(now);
  const { language, namedMs } = of;
  const lists = new Lists(client, now);
  const popular = await popularWords(client, await Judge.open(client), [language, day]);
  const lines = suggestLines(await lists.named(language, namedMs), popular);
  const changed = await lists.save("suggest", language, lines);
  return changed + (await lists.save("trending", language, trendingLines(popular, over)));
}

/** Counts the marks and writes the lists that changed; answers how many. */
export async function buildWords(desk: Desk, now: Date, extent = EVERYTHING): Promise<number> {
  await count(desk, india(now).day, extent.days);
  let written = 0;
  for (const language of LANGUAGES)
    written += await inWorker(desk, (client) => write(client, now, { language, ...extent }));
  return written;
}
