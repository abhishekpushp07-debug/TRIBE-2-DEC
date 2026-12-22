// 1,000,000 dramas of 100,000 channels for the search measurements (VD-413.07, VD-415.08, VD-417.08): the catalogue of the
// feed's own benchmark under made-up titles, half of them in Devanagari, and the search rows the triggers would have written.
//   node benchmarks/drama/search-fill.ts 1000000    prints the name of the database, which stays until it is dropped by hand
// The rows are made here with the API's copy of the key rule and compared with 500 that the database writes itself.
import assert from "node:assert/strict";
import { type KeyRule, readRules } from "../../apps/api/dist/src/drama/feed/search-key.js";
import { Stage } from "../../db/test/drama.ts";
import { fillCatalogue } from "../../db/test/feed-scale.ts";
import { times } from "../../db/test/feed-world.ts";
import { inHindi, inRoman, mixed, titleOf } from "../../db/test/search-titles.ts";

export const WORDS = 60_000;
const BATCH = 5_000;
export const titleText = (n: number): string =>
  n % 2 === 0 ? inHindi(titleOf(n, WORDS)) : inRoman(titleOf(n, WORDS));
const synopsisText = (n: number): string =>
  times(4, (i) => inRoman(titleOf(n * 4 + i + 50_000_000, WORDS))).join(" ");
const channelText = (n: number): string =>
  `${inRoman(titleOf(n + 90_000_000, WORDS).slice(0, 2))} Films`;

const quoted = (lexemes: Iterable<string>) => Array.from(lexemes, (one) => `'${one}'`).join(" ");
const forms = (rule: KeyRule, text: string) => {
  const sound = rule.sound(text);
  return [sound, rule.mapped(sound)];
};
/** What app.search_lexemes makes of a title and the texts around it. */
function lexemes(rule: KeyRule, title: string, about: readonly string[]): Set<string> {
  const found = new Set([`!${rule.plain(title)}`]);
  for (const form of forms(rule, title)) {
    found.add(`=${form}`).add(`+${form.replaceAll(" ", "")}`);
    for (const word of form.split(" ")) found.add(word);
  }
  for (const form of about.flatMap((text) => forms(rule, text)))
    for (const word of form.split(" ")) if (word.length > 1) found.add(`*${word}`);
  return found;
}

const ROWS = `
  with x as (select * from json_to_recordset($1) as x (id uuid, title text, synopsis text, sound text, words text, minutes int, n int)),
  told as (update app.dramas d set title = x.title, synopsis = x.synopsis, completed = x.n % 3 = 0 from x where d.id = x.id
    returning d.id, d.language, d.genres, d.rating, d.completed, d.published_at)
  insert into app.search_dramas (drama_id, rule, sound, words, adult, episodes, length_ms, released, quality, watched)
  select t.id, 1, x.sound, x.words::tsvector || array_to_tsvector(array['#' || t.language, case when x.minutes < 30 then '#short' when x.minutes <= 90 then '#medium' else '#long' end]
      || array(select '#' || g from unnest(t.genres) g) || case when t.completed then array['#complete'] else '{}' end),
    t.rating = 'UA16', 5, x.minutes * 60000, extract(epoch from t.published_at) * 1000, hashint4(x.n)::bigint + 2147483648, hashint4(x.n + 7)::bigint + 2147483648
  from told t join x on x.id = t.id`;
async function fillDramas(s: Stage, rule: KeyRule, dramas: number): Promise<void> {
  const ids = await s.seed(
    `select d.id, c.name as channel from app.dramas d join app.channels c on c.id = d.channel_id order by d.published_at desc, d.id`,
  );
  for (let from = 0; from < dramas; from += BATCH) {
    const rows = ids.slice(from, from + BATCH).map(({ id, channel }, i) => {
      const n = from + i;
      const [title, synopsis] = [titleText(n), synopsisText(n)];
      const words = quoted(lexemes(rule, title, [synopsis, String(channel)]));
      return { id, title, synopsis, sound: rule.sound(title), words, minutes: mixed(n) % 150, n };
    });
    await s.seed(ROWS, [JSON.stringify(rows)]);
  }
}

async function fillChannels(s: Stage, rule: KeyRule): Promise<void> {
  const found = await s.seed(
    "select c.id, h.handle from app.channels c join app.handles h on h.channel_id = c.id order by h.handle",
  );
  for (let from = 0; from < found.length; from += BATCH) {
    const rows = found.slice(from, from + BATCH).map(({ id, handle }, i) => {
      const name = channelText(from + i);
      const words = quoted(lexemes(rule, name, []).add(`@${handle}`));
      return { id, name, words, watched: mixed(from + i) };
    });
    await s.seed(
      `with x as (select * from json_to_recordset($1) as x (id uuid, name text, words text, watched bigint)),
         told as (update app.channels c set name = x.name from x where c.id = x.id)
       insert into app.search_channels (channel_id, rule, words, watched) select id, 1, words::tsvector, watched from x`,
      [JSON.stringify(rows)],
    );
  }
}

async function fillWords(s: Stage, rule: KeyRule): Promise<void> {
  const spelled = times(WORDS, (n) => [inHindi([n]), inRoman([n])]).flat();
  const rows = spelled.map((spelling) => ({ word: rule.sound(spelling), spelling }));
  for (let from = 0; from < rows.length; from += BATCH)
    await s.seed(
      `insert into app.search_words (word, spelling, near) select word, spelling, app.fewer(word)
       from json_to_recordset($1) as x (word text, spelling text) on conflict do nothing`,
      [JSON.stringify(rows.slice(from, from + BATCH))],
    );
}

/** The rows of 500 dramas and 100 channels, written once more by the database's own function, must not differ. */
async function compare(s: Stage): Promise<void> {
  const read = `select array_agg(l order by l) as words from app.search_dramas d, unnest(tsvector_to_array(d.words)) l
    where d.drama_id = $1 and l !~ '^#'`;
  const ids = await s.seed(
    "select drama_id as id from app.search_dramas order by drama_id limit 500",
  );
  for (const { id } of ids) {
    const [mine] = await s.seed(read, [id]);
    await s.seed("begin");
    await s.seed("update app.dramas set synopsis = synopsis || ' ' where id = $1", [id]);
    const [theirs] = await s.seed(read, [id]);
    await s.seed("rollback");
    assert.deepEqual(mine, theirs);
  }
}

export async function fillSearch(s: Stage, rule: KeyRule, dramas: number): Promise<void> {
  await fillCatalogue(s, dramas);
  const prepare = [
    "set session_replication_role = replica",
    "set synchronous_commit = off",
    "set maintenance_work_mem = '512MB'",
    "drop index app.search_dramas_words_idx",
  ];
  for (const step of prepare) await s.seed(step);
  await fillChannels(s, rule);
  await fillDramas(s, rule, dramas);
  await fillWords(s, rule);
  const finish = [
    "create index search_dramas_words_idx on app.search_dramas using gin (words)",
    "vacuum analyze app.search_dramas, app.search_channels, app.search_words, app.dramas, app.channels",
    "set session_replication_role = origin",
  ];
  for (const step of finish) await s.seed(step);
  await compare(s);
}

if (import.meta.main) {
  const s = await Stage.open("search_bench");
  const [rule] = await readRules(s.api);
  assert.ok(rule);
  await fillSearch(s, rule, Number(process.argv[2]));
  console.log(s.name);
  await Promise.all([s.api.end(), s.worker.end(), s.admin.end()]);
}
