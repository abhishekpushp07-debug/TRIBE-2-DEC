// VD-703.03. A still of a held video is no cover. Its picture print (VD-711) is laid beside those of the held and removed videos.
import { still } from "../safety/overlap.ts";
import { bands, fingerprint, PRINT_FILE, SMALL } from "../safety/print.ts";
import { caged, source, words } from "./cage.ts";
import { PICTURE } from "./jpeg.ts";
import type { Task } from "./task.ts";

interface Near {
  restriction_id: string;
  hashes: Buffer;
}
const NEAR = "select restriction_id, hashes from app.held_prints($1, $2)";
const NOTE = "select app.note_try($1, $2) as reason";

/** Reads `upright.png`, the cover as it was drawn again. */
export async function refuseStill(task: Task): Promise<void> {
  const { dir, signal, job } = task;
  const small = ["-vf", SMALL, "-f", "rawvideo", PRINT_FILE];
  const args = [...words("-nostdin -v error -y"), ...source("png_pipe", "upright.png"), ...small];
  await caged({ tool: "ffmpeg", args, dir, limits: PICTURE, signal });
  const print = await fingerprint(dir);
  const wanted = [...new Set([...bands(print.hashes), ...bands(print.mirrored)])];
  await task.refuse(async (c) => {
    const { rows } = await c.query<Near>(NEAR, [job.asset.id, wanted]);
    const held = rows.find(({ hashes }) => still(print, hashes));
    if (!held) return null;
    const noted = [job.asset.id, held.restriction_id];
    return (await c.query<{ reason: string }>(NOTE, noted)).rows[0]?.reason ?? null;
  });
}
