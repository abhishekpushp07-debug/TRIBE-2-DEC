// VD-223.13: the word lists of the creators' texts, out of the database and in again.
//   node scripts/drama/word-list.ts show          prints every word: language, how it is looked for, category, word
//   node scripts/drama/word-list.ts load <sheet>  puts such a sheet in the place of the lists, when it does no worse on the
//                                                 marked phrases (tests/drama/phrases.tsv); else it names those it fails on
// DATABASE_URL is the worker's login. The worker then reads everything public again by itself (VD-223.12).
import { readFileSync } from "node:fs";
import process from "node:process";
import pg from "pg";
import { compare, normal, readingOf, typed } from "@tribe/policy";

const PHRASES = new URL("../../tests/drama/phrases.tsv", import.meta.url);
const rowsOf = (sheet: string): string[][] =>
  sheet
    .trimEnd()
    .split("\n")
    .slice(1)
    .map((line) => line.split("\t"));
const HEAD = "language\thow\tcategory\tword";

const phrases = rowsOf(readFileSync(PHRASES, "utf8")).map(([mark, text = ""]) => ({
  text,
  bad: mark === "bad",
}));
async function heldIn(db: pg.Client): Promise<Set<string>> {
  const readings = JSON.stringify(phrases.map(({ text }) => ({ text, ...readingOf(text, "hi") })));
  const { rows } = await db.query<{ text: string }>(
    "select r ->> 'text' as text from jsonb_array_elements($1) r where app.text_reason(r) is not null",
    [readings],
  );
  return new Set(rows.map(({ text }) => text));
}

async function show(db: pg.Client): Promise<void> {
  const { rows } = await db.query<{ line: string }>(
    `select concat_ws(E'\\t', language, how, category, word) as line from app.language_words order by language, how, category, word`,
  );
  console.log([HEAD, ...rows.map(({ line }) => line)].join("\n"));
}

/** Words go in as the check reads them: in normal form, or as they are spelled. */
async function load(db: pg.Client, sheet: string): Promise<void> {
  const words = rowsOf(readFileSync(sheet, "utf8")).map(([language, how, category, word = ""]) => ({
    language,
    how,
    category,
    word: how === "typed" ? typed(word)[0].trim() : normal(word),
  }));
  const before = await heldIn(db);
  await db.query("delete from app.language_words");
  await db.query(
    `insert into app.language_words (language, how, category, word) select distinct w.language, w.how, w.category, w.word
     from jsonb_to_recordset($1) w (language text, how text, category text, word text)`,
    [JSON.stringify(words)],
  );
  const { worse, missed, held } = compare(phrases, before, await heldIn(db));
  if (worse) await db.query("rollback");
  if (worse) process.exitCode = 1;
  console.log(JSON.stringify({ loaded: !worse, words: words.length, missed, held }));
}

const [command = "", sheet = ""] = process.argv.slice(2);
const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
await db.query("begin");
await db.query("select set_config('try.worker_id', 'word-list', true)");
if (command === "show") await show(db);
else await load(db, sheet);
await db.query("commit");
await db.end();
