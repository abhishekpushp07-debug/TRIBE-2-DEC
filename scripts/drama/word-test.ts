// VD-414.13 (plan 07): turns what people typed into a score.
//   node scripts/drama/word-test.ts <sheet> <address of the API>
// The sheet has one line for each search: what was typed, a tab, the title of the drama the person was shown. A search counts
// when that title stands in the top 3. Each miss is printed as one line for tests/drama/words-people.json, which keeps the
// search tests red until it is found. Below 90 of 100 the script fails.
import { readFileSync } from "node:fs";
import process from "node:process";

const [sheet = "", address = ""] = process.argv.slice(2);
const TOP = 3;
const ENOUGH = 0.9;

const isAnswer = (value: unknown): value is { dramas: { title: string }[] } =>
  typeof value === "object" && value !== null && "dramas" in value;

const lines = readFileSync(sheet, "utf8")
  .split(/\r?\n/u)
  .filter((line) => line.includes("\t"));
let found = 0;
for (const line of lines) {
  const [typed = "", title = ""] = line.split("\t").map((part) => part.trim());
  const query = new URLSearchParams({ q: typed, ua16: "1" }).toString();
  const response = await fetch(`${address}/api/v1/public/search?${query}`);
  const answer: unknown = await response.json();
  if (!isAnswer(answer)) throw new Error(`the API answers ${response.status}`);
  if (answer.dramas.slice(0, TOP).some((card) => card.title === title)) found += 1;
  else console.log(JSON.stringify([title, typed]));
}
const share = lines.length === 0 ? 0 : found / lines.length;
console.log(`${found} of ${lines.length} found in the top ${TOP}: ${Math.round(share * 100)}%`);
process.exitCode = share >= ENOUGH ? 0 : 1;
