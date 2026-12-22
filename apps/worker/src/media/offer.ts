// VD-215 and VD-216. The pictures around an episode: covers its creator can choose from, and the seek preview.
import { readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { source } from "./cage.ts";
import { SHEET, type Rendition } from "./convert.ts";
import type { Video } from "./inspect.ts";
import { jpeg } from "./jpeg.ts";
import { fit, GROUP } from "./ladder.ts";
import { previewTimes } from "./playlist.ts";

interface Episode {
  dir: string;
  video: Video;
  renditions: Rendition[];
  /** Milliseconds of the covers to offer. */
  posters: number[];
  signal?: AbortSignal | undefined;
}

/** The start file and the one segment that holds a moment, as a small film of its own, and the picture's number in it. */
async function around(dir: string, { w, segments }: Rendition, at: number): Promise<number> {
  let from = 0;
  const part = segments.find(({ seconds }) => {
    if (at < from + seconds) return true;
    from += seconds;
    return false;
  });
  const names = ["init.mp4", part?.name ?? "000.m4s"];
  const bytes = await Promise.all(names.map((name) => readFile(join(dir, String(w), name))));
  await writeFile(join(dir, "moment.mp4"), Buffer.concat(bytes));
  return at - from;
}

/** Cut out of the largest finished quality, so that every offered cover shows what was judged. */
export async function covers({
  dir,
  video,
  renditions,
  posters,
  signal,
}: Episode): Promise<string[]> {
  const top = renditions.at(-1);
  if (!top) return [];
  const names: string[] = [];
  for (const [i, ms] of posters.entries()) {
    const out = `poster-${i + 1}.jpg`;
    const picture = Math.round((await around(dir, top, ms / 1000)) * video.fps);
    const filter = `select='gte(n\\,${picture})',scale=${top.w}:${top.h}`;
    const input = source("mov", "moment.mp4");
    await jpeg({ input, filter, out, mostBytes: 400_000 }, { dir, signal });
    names.push(out);
  }
  return names;
}

export async function preview({ dir, video, signal }: Episode): Promise<string[]> {
  const sheets = (await readdir(dir)).filter((name) => /^sheet-\d\d\.png$/u.test(name)).sort();
  const names = sheets.map((name) => name.replace("sheet", "strip").replace("png", "jpg"));
  const { w, h } = fit(video, SHEET.w);
  const filter = `scale=${w * SHEET.columns}:${h * SHEET.rows}`;
  for (const [i, sheet] of sheets.entries())
    await jpeg(
      { input: source("png_pipe", sheet), filter, out: names[i] ?? "", mostBytes: 64_000 },
      { dir, signal },
    );
  await writeFile(join(dir, "strip.vtt"), previewTimes(video, GROUP));
  return [...names, "strip.vtt"];
}
