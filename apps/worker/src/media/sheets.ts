// VD-221. The seek preview as the judge sees it: every small picture, at the size of all the others.
import { caged, source, words } from "./cage.ts";
import { SHEET } from "./convert.ts";
import { EDGE, showPictures, type Taken, type Work } from "./frames.ts";
import type { Video } from "./inspect.ts";
import { GROUP } from "./ladder.ts";

/** Shows every small picture of the seek preview. In the video each lasts a thirtieth of a second; there it stands still. */
export async function sampleSheets(
  { seconds }: Pick<Video, "seconds">,
  work: Work,
): Promise<Taken> {
  const { dir, signal, see } = work;
  const tiles = Math.ceil(seconds / GROUP);
  const { columns, rows } = SHEET;
  await caged({
    tool: "ffmpeg",
    args: [
      ...words("-nostdin -v error"),
      ...source("image2", "sheet-%02d.png"),
      ...words(
        `-vf untile=${columns}x${rows},scale=${EDGE}:${EDGE}:flags=bicubic -fps_mode passthrough`,
      ),
      ...words(`-frames:v ${tiles} -pix_fmt rgb24 -f rawvideo pipe:1`),
    ],
    dir,
    limits: { cpuS: 60 + seconds, wallS: 300 + 6 * seconds, memoryMb: 3000, fileMb: 1 },
    signal,
    read: (bytes) => showPictures(bytes, see),
  });
  return { times: Array.from({ length: tiles }, (_, i) => i * GROUP * 1000), complete: true };
}
