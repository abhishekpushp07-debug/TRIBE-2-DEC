// Real packages for the browser tests: small clips that our own converter turns into what an upload becomes. Test data only.
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { finish } from "../../apps/worker/src/media/finish.ts";
import { converted } from "../../apps/worker/test/media/converted.ts";
import { clip, scratch } from "../../apps/worker/test/media/files.ts";
import { folder } from "./edge-lab.ts";

const root = await scratch("web");

/** A clip with a moving picture and a tone, converted as an upload is; what comes back is the folder of its package. */
export async function packageOf(name: string, seconds = 7): Promise<string> {
  const made = await converted(join(root, name), null, (file) =>
    clip(file, { seconds, rate: "25" }),
  );
  const { files } = await finish({ ...made, posters: [] });
  const out = join(root, `${name}-out`);
  for (const file of Object.keys(files)) await cp(join(made.dir, file), join(out, file));
  await rm(made.dir, { recursive: true });
  return out;
}

/** Captions, listed by the main playlist as HLS says and as VD-217.13 will write them. */
export async function addCaptions(made: string, language: string, text: string): Promise<void> {
  const main = await readFile(join(made, "master.m3u8"), "utf8");
  const line = `#EXT-X-MEDIA:TYPE=SUBTITLES,GROUP-ID="text",NAME="${language}",LANGUAGE="${language}",URI="captions/${language}.m3u8"\n`;
  const listed = main
    .replace("#EXT-X-STREAM-INF:", `${line}#EXT-X-STREAM-INF:`)
    .replaceAll(/(CODECS="[^"]+")(?!,SUB)/gu, '$1,SUBTITLES="text"');
  await writeFile(join(made, "master.m3u8"), listed);
  await mkdir(join(made, "captions"), { recursive: true });
  await writeFile(join(made, `captions/${language}.vtt`), text);
  await writeFile(
    join(made, `captions/${language}.m3u8`),
    `#EXTM3U\n#EXT-X-TARGETDURATION:600\n#EXT-X-PLAYLIST-TYPE:VOD\n#EXTINF:600,\n${language}.vtt\n#EXT-X-ENDLIST\n`,
  );
}
/** Puts a package where the edge finds that of an episode. */
export const place = (made: string, drama: string, pack: string): Promise<void> =>
  cp(made, join(folder, "p", drama, pack), { recursive: true });
