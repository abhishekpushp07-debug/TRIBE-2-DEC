// VD-705.11: one command prints what a lawyer signs, and says whether the last signature still stands for it.
//   DATABASE_URL=<the worker's login> node scripts/drama/legal-print.ts [file of the signature]
// The owner keeps the signed paper. The file, in a public repository, holds the number of that print and the day, and no name:
//   {"print": "<64 digits>", "signed": "2027-01-15"}
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import pg from "pg";
import { z } from "zod";
import { legalText, numberOf, WORDS } from "./legal-text.ts";

const Signature = z.strictObject({
  print: z.string().regex(/^[0-9a-f]{64}$/u),
  signed: z.iso.date(),
});
const SPAN = (column: string): string =>
  `case when ${column} > interval '48 hours' then extract(day from ${column}) || ' days' else extract(epoch from ${column})::int / 3600 || ' hours' end`;
const CLOCKS = `select format('%s, version %s, from %s: acknowledged in %s, decided in %s. %s', category, version, to_char(from_day, 'YYYY-MM-DD'),
    ${SPAN("acknowledge_in")}, ${SPAN("decide_in")}, source) as line from app.clocks order by category, version`;

function standing(file: string, print: string): string {
  if (!existsSync(file)) return "no";
  const paper = Signature.parse(JSON.parse(readFileSync(file, "utf8")));
  return paper.print === print ? `yes, on ${paper.signed}` : "no";
}

const file = process.argv[2] ?? join(import.meta.dirname, "../../docs/approvals/legal-print.json");
const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
try {
  await db.query("select set_config('try.worker_id', 'legal-print', false)");
  const { rows } = await db.query<{ line: string }>(CLOCKS);
  const text = legalText(
    rows.map(({ line }) => line),
    WORDS,
  );
  const print = numberOf(text);
  console.log(
    `Print ${print}\nSigned: ${standing(file, print)}\nThe lawyer's name, enrolment number, date and signature:\n\n${text}`,
  );
} finally {
  await db.end();
}
