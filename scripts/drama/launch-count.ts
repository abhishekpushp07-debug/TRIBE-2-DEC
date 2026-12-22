// VD-110.18: are enough dramas live for the launch: 20 in Hindi, and 5 in each of 5 other languages? A drama counts when a guest
// can start it now. Leaves with 1 while it is red.
//   DATABASE_URL=<the API's login> node scripts/drama/launch-count.ts
import pg from "pg";
import { LANGUAGE_NAMES } from "@tribe/validators";

const url = process.env.DATABASE_URL ?? "";
if (url === "") throw new Error("DATABASE_URL is not set");
const HINDI = 20;
const OTHER = 5;
const LANGUAGES = 5;

const db = new pg.Client({ connectionString: url });
await db.connect();
const { rows } = await db.query<{ language: string; live: number }>(
  "select language, count(*)::int as live from app.eligible_dramas group by language",
);
await db.end();

const live = new Map(rows.map((row) => [row.language, row.live]));
const lines = Object.entries(LANGUAGE_NAMES).map(([code, { en }]) => {
  const [count, wanted] = [live.get(code) ?? 0, code === "hi" ? HINDI : OTHER];
  return { hindi: code === "hi", enough: count >= wanted, text: `${en} ${count} of ${wanted}` };
});
const others = lines.filter(({ hindi, enough }) => enough && !hindi).length;
const green = others >= LANGUAGES && lines.some(({ hindi, enough }) => enough && hindi);
for (const { text } of lines) console.log(text);
console.log(green ? "green" : `red: ${others} of ${LANGUAGES} other languages have ${OTHER}`);
process.exitCode = green ? 0 : 1;
