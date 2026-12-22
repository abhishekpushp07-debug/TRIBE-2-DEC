// Files for the media tests: a scratch folder that removes itself, and small clips made by ffmpeg on the spot.
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after } from "node:test";

/** A folder for one test file, removed when the file ends. Call it at the top level of the test file. */
export async function scratch(tag: string): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), `media-${tag}-`));
  after(() => rm(dir, { recursive: true, force: true }));
  return dir;
}
