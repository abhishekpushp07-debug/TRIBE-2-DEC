// VD-710, VD-711. Called by the media worker after the inspection and before a file may become ready: known(), then match().
// An answer is a fact in the database already: the file's episode is held and a person has the case.
import { readFile } from "node:fs/promises";
import type { Pool } from "pg";
import type { Outbox } from "../outbox";
import { type Overlap, overlap } from "./overlap";
import { bands, type Print } from "./print";

export { fingerprint, PRINT_FILE, PRINT_FILTER } from "./print";

interface File {
  mediaId: string;
  sha256: string;
}
/** True when this very file is on a list of known abuse: sealed, its account frozen, no conversion. */
export async function known(outbox: Outbox, { mediaId, sha256 }: File): Promise<boolean> {
  const sql = "select app.check_known($1, $2) as yes";
  const { rows } = await outbox.tx("safety.known", (c) =>
    c.query<{ yes: boolean }>(sql, [mediaId, sha256]),
  );
  return rows[0]?.yes === true;
}

/** The operator's command: replaces one list by a file of SHA-256 sums, one a line. A damaged line refuses the whole file. */
export async function loadKnown(pool: Pool, list: string, file: string): Promise<number> {
  const text = (await readFile(file, "utf8")).trim().toLowerCase();
  const sql = "select app.load_known($1, $2) as n";
  const { rows } = await pool.query<{ n: number }>(sql, [list, text.split(/\s*\n\s*/u)]);
  return rows[0]?.n ?? 0;
}

interface Candidate {
  seq: string;
  hashes: Buffer;
  exact: boolean;
}
export interface Match extends Overlap {
  print: string;
}
const SAVE = "select app.save_print($1, $2, $3, $4, $5)";
const CLOSE = "select seq, hashes, exact from app.print_candidates($1, $2)";
const HOLD = "select app.hold_match($1, $2, $3)";
/** Saves the print and compares it in one transaction, one file at a time: of two at the same moment the second sees the first. */
export async function match(outbox: Outbox, file: File & { print: Print }): Promise<Match[]> {
  const { mediaId, sha256, print } = file;
  const whole = { at: 0, otherAt: 0, seconds: print.seconds, change: "same" } as const;
  return outbox.tx("safety.match", async (c) => {
    await c.query(SAVE, [mediaId, sha256, print.seconds, print.hashes, bands(print.hashes)]);
    const wanted = [...new Set([...bands(print.hashes), ...bands(print.mirrored)])];
    const { rows } = await c.query<Candidate>(CLOSE, [mediaId, wanted]);
    const found = rows.flatMap(({ seq, hashes, exact }): Match[] => {
      const where = exact ? whole : overlap(print, hashes);
      return where === null ? [] : [{ print: seq, ...where }];
    });
    for (const m of found) await c.query(HOLD, [mediaId, m.print, m]);
    return found;
  });
}
