// VD-516.14: scores the comment filter on marked comments, for each kind of writing and for all.
//   node scripts/drama/filter-score.ts <sheet>
// A line of the sheet has a mark (bad or clean), a tab, the writing (hindi, roman or english), a tab and the comment. The words
// are those of the migrations, at the level Basic. Exit 1: fewer than 90 of 100 bad ones are held, or 5 of 100 clean ones are.
// Exit 2: a line has another shape.
import { readFileSync } from "node:fs";
import process from "node:process";
import pg from "pg";
import { cloneDb, ensureTemplate } from "../../db/testdb.mjs";
import { plain, signOf } from "../../packages/policy/dist/index.js";

const LINE = /^(?<mark>bad|clean)\t(?<writing>hindi|roman|english)\t(?<text>\S.*)$/u;
interface Marked {
  readonly bad: boolean;
  readonly writing: string;
  readonly text: string;
}
interface Scored extends Marked {
  readonly held: boolean;
}

function read(sheet: string): Marked[] {
  const lines = readFileSync(sheet, "utf8").trimEnd().split("\n");
  return lines.map((line, at) => {
    const { mark, writing = "", text = "" } = LINE.exec(line)?.groups ?? {};
    if (mark !== undefined) return { bad: mark === "bad", writing, text };
    console.error(`line ${String(at + 1)} has another shape`);
    return process.exit(2);
  });
}

const HELD = `select app.held_word(t, null) is not null as held
  from unnest($1::text[]) with ordinality x (t, n) order by n`;
/** What the filter makes of them, in a database of its own. */
async function scored(comments: readonly Marked[]): Promise<Scored[]> {
  await ensureTemplate();
  const database = await cloneDb("score");
  const c = new pg.Client({ connectionString: database.urls.app_user });
  try {
    await c.connect();
    const texts = comments.map(({ text }) => plain(text));
    const { rows } = await c.query<{ held: boolean }>(HELD, [texts]);
    return comments.map((comment, at) => ({
      ...comment,
      held: rows[at]?.held === true || signOf(comment.text) !== null,
    }));
  } finally {
    await c.end();
    await database.drop();
  }
}

function shares(writing: string, all: readonly Scored[]) {
  const bad = all.filter((comment) => comment.bad);
  const clean = all.filter((comment) => !comment.bad);
  const share = (group: readonly Scored[]) => {
    const held = group.filter((comment) => comment.held).length;
    return Number(((100 * held) / Math.max(1, group.length)).toFixed(1));
  };
  return { writing, bad: bad.length, caught: share(bad), clean: clean.length, held: share(clean) };
}

const all = await scored(read(process.argv[2] ?? ""));
for (const [writing, group] of Map.groupBy(all, (comment) => comment.writing))
  console.log(JSON.stringify(shares(writing, group)));
const total = shares("all", all);
console.log(JSON.stringify(total));
const wrong = (bad: boolean) =>
  all.filter((comment) => comment.bad === bad && comment.held !== bad).map(({ text }) => text);
console.log(JSON.stringify({ missed: wrong(true), held: wrong(false) }));
process.exitCode = total.caught >= 90 && total.held < 5 ? 0 : 1;
