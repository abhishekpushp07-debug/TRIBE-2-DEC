// What the media worker keeps of a video's pictures (VD-711), for made-up films and changed copies of them.
import assert from "node:assert/strict";
import { rm } from "node:fs/promises";
import { CHANGES, copies, film, folder, pictures } from "./clips.ts";
import type { Stage } from "./drama.ts";
import {
  type Print,
  PRINT_FILTER,
  bands,
  fingerprint,
} from "../../apps/worker/dist/src/safety/print.js";

/** The print of one film, and those of its ten changed copies. */
export async function printsOf(seed: number): Promise<Print[]> {
  const own = await folder();
  const files = await copies(own, film(seed, 45), ["original", ...Object.keys(CHANGES)]);
  const dirs = await pictures(files, PRINT_FILTER);
  const made = await Promise.all(dirs.map((dir) => fingerprint(dir)));
  await rm(own, { recursive: true });
  return made;
}
/** Saved as the look of the first episode of a drama. */
export async function look(s: Stage, drama: string, print: Print | undefined): Promise<void> {
  assert.ok(print);
  await s.asWorker(
    `select app.save_print(m.id, m.sha256, $2, $3, $4) from app.episodes e join app.media_assets m on m.id = e.media_id
     where e.drama_id = $1 and e.number = 1`,
    [drama, print.seconds, print.hashes, bands(print.hashes)],
  );
}
