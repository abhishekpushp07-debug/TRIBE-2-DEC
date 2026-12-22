// VD-710, VD-711. Called by the media worker: known() before a file is converted, match() before it may become ready.
// An answer is a fact in the database already: the file's episode is held and a person has the case.
import { readFile } from "node:fs/promises";
import { setImmediate as breathe } from "node:timers/promises";
import type { Pool } from "pg";
import type { Outbox } from "./tx";
import { type Hit, type Near, nearest } from "./closer";
import { type Overlap, overlap } from "./overlap";
import { HASH, type Print, WINDOWS } from "./print";
import { type Heard, heard } from "./sounds";

export { fingerprint, PRINT_FILE, PRINT_FILTER, SOUND_FILE, SOUND_FILTER } from "./print";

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

export interface Match extends Overlap {
  print: string;
}
export interface Compared {
  /** Earlier files of other accounts that show the same pictures. Each holds the episode, unless its owner allowed it. */
  matches: Match[];
  /** Earlier files with the same sound, whoever they belong to. A song alone holds nobody (VD-712.05). */
  songs: (Heard & { print: string })[];
  /** Of what passed: the most seconds alike within ten. Nine would have been a match. */
  closest: number;
}
interface Candidate {
  seq: string;
  hashes: Buffer;
  sound: Buffer | null;
}
const NEAR = "select key, seq, owner_id from app.print_near($1, $2, $3)";
const ROWS = "select seq, hashes, sound from app.fingerprints where seq = any ($1)";

/** Without the seconds that many accounts show: an empty picture is far from everything. */
function without({ common }: Near, print: Print): Print {
  const [hashes, mirrored] = [Buffer.from(print.hashes), Buffer.from(print.mirrored)];
  for (const second of common)
    for (const w of WINDOWS.keys()) {
      const at = (w * print.seconds + second) * HASH;
      for (const side of [hashes, mirrored]) side.fill(0, at, at + HASH);
    }
  return { ...print, hashes, mirrored };
}

/** Compares one print with the stored ones that were made the same way. A file on its way at the same moment is among them or
 * finds this one: the print was saved first, and prints are saved one at a time. */
async function compare(outbox: Outbox, mediaId: string, print: Print): Promise<Compared> {
  const places = { pictures: print.places, sounds: print.sound.places };
  const keys = [...new Set([...places.pictures.keys(), ...places.sounds.keys()])];
  const { near, rows } = await outbox.tx("safety.near", async (c) => {
    const hits = await c.query<Hit>(NEAR, [mediaId, print.version, keys]);
    const near = nearest(places, hits.rows);
    const wanted = [...new Set([...near.same, ...near.pictures, ...near.sounds])];
    return { near, rows: (await c.query<Candidate>(ROWS, [wanted])).rows };
  });
  const mine = without(near, print);
  const whole = { at: 0, otherAt: 0, seconds: print.seconds, change: "same" } as const;
  const out: Compared = { matches: [], songs: [], closest: 0 };
  for (const { seq, hashes, sound } of rows) {
    await breathe(); // the lease of a long film is renewed between two looks
    const answer = near.same.has(seq) ? { where: whole } : overlap(mine, hashes);
    if (answer.where === null) out.closest = Math.max(out.closest, answer.most);
    else out.matches.push({ print: seq, ...answer.where });
    const song = sound && heard(print.sound, sound);
    if (song) out.songs.push({ print: seq, ...song });
  }
  return out;
}

const SAVE = "select app.save_print($1, $2, $3, $4, $5, $6)";
const PICTURES = "select app.take_match($1, $2, $3)";
const SOUND = "select app.take_sound($1, $2, $3)";
const DONE = "select app.end_match($1)";
/** Keeps a print. A newer way of printing takes the place of the older one. */
export async function save(outbox: Outbox, file: File & { print: Print }): Promise<void> {
  const { version, seconds, hashes, sound } = file.print;
  await outbox.tx("safety.print", (c) =>
    c.query(SAVE, [file.mediaId, file.sha256, version, seconds, hashes, sound.stored]),
  );
}
/** Saves the first of the prints, compares each with the stored ones of its kind, and writes down what it found. There is a
 * second one only while older files are printed again another way. Asked twice, it writes once. */
export async function match(
  outbox: Outbox,
  file: File & { prints: readonly [Print, ...Print[]] },
): Promise<Compared> {
  const { mediaId, sha256, prints } = file;
  await save(outbox, { mediaId, sha256, print: prints[0] });
  const all: Compared = { matches: [], songs: [], closest: 0 };
  for (const print of prints) {
    const { matches, songs, closest } = await compare(outbox, mediaId, print);
    all.matches.push(...matches);
    all.songs.push(...songs);
    all.closest = Math.max(all.closest, closest);
  }
  await outbox.tx("safety.match", async (c) => {
    for (const m of all.matches) await c.query(PICTURES, [mediaId, m.print, m]);
    for (const s of all.songs) await c.query(SOUND, [mediaId, s.print, s]);
    await c.query(DONE, [mediaId]);
  });
  return all;
}
