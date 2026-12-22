// VD-217.05, VD-217.13. The text files that bring captions to a player: WebVTT, its own small playlist, and the rows of the main
// playlist that name them. This is how HLS itself lists captions, so a browser on an iPhone or a TV has the same menu.
import { createHash } from "node:crypto";
import type { Store } from "@tribe/store";
import type { CaptionLine } from "@tribe/validators";
import type { Files } from "./pack.ts";
import { clock } from "./playlist.ts";

const SIGNS: Readonly<Record<string, string>> = { "&": "&amp;", "<": "&lt;", ">": "&gt;" };
/** Every sign stands for itself, but bold and italic are marks. */
const shown = (text: string): string =>
  text.replace(/[&<>]/gu, (sign) => SIGNS[sign] ?? sign).replace(/&lt;(\/?[bi])&gt;/gu, "<$1>");
/** Urdu runs from right to left also where a line begins with an English word or a number. */
const RIGHT_TO_LEFT = "\u200F";

function captionFile(language: string, lines: readonly CaptionLine[]): string {
  const side = language === "ur" ? RIGHT_TO_LEFT : "";
  const all = lines.map(({ start_ms, end_ms, text }) => {
    const rows = shown(text).replace(/^/gmu, side);
    return `${clock(start_ms / 1000)} --> ${clock(end_ms / 1000)}\n${rows}\n`;
  });
  return `WEBVTT\nX-TIMESTAMP-MAP=MPEGTS:0,LOCAL:00:00:00.000\n\n${all.join("\n")}`;
}
/** One file for the whole length: captions weigh less than one picture. */
const captionPlaylist = (file: string, ms: number): string =>
  `#EXTM3U\n#EXT-X-VERSION:7\n#EXT-X-TARGETDURATION:${Math.ceil(ms / 1000)}\n#EXT-X-PLAYLIST-TYPE:VOD\n` +
  `#EXTINF:${(ms / 1000).toFixed(3)},\n${file}\n#EXT-X-ENDLIST\n`;

interface Track {
  language: string;
  /** Its playlist inside the package. */
  uri: string;
}
/** The language by its own name: "हिन्दी", "தமிழ்". */
const nameOf = (language: string): string =>
  new Intl.DisplayNames([language], { type: "language" }).of(language) ?? language;
const OURS = /#EXT-X-MEDIA:TYPE=SUBTITLES,.*\n|,SUBTITLES="[^"]*"/gu;
/** The main playlist with these captions and no others. Whatever else it lists stays as it is. */
function withCaptions(main: string, tracks: readonly Track[]): string {
  const bare = main.replace(OURS, "");
  if (tracks.length === 0) return bare;
  const list = tracks.map(
    ({ language, uri }) =>
      `#EXT-X-MEDIA:TYPE=SUBTITLES,GROUP-ID="captions",NAME="${nameOf(language)}",LANGUAGE="${language}",` +
      `AUTOSELECT=YES,DEFAULT=NO,URI="${uri}"\n`,
  );
  return bare
    .replace(/#EXT-X-STREAM-INF:.*/gu, (line) => `${line},SUBTITLES="captions"`)
    .replace("#EXT-X-STREAM-INF", (first) => list.join("") + first);
}

export type Shelf = Pick<Store, "text" | "putText">;
/** A package in the store and the captions that everybody may see. */
export interface Package {
  /** Its place in the store, ending in "/". */
  folder: string;
  ms: number;
  /** The main playlist that new plays are given. */
  playlist: string;
  files: Files;
  tracks: { language: string; lines: CaptionLine[] }[];
}
/** Writes a text into the package, unless it holds these letters already, and gives its name there. */
async function keep(
  shelf: Shelf,
  { folder, files }: Package,
  [name, text]: [string, string],
): Promise<string> {
  const sha = createHash("sha256").update(text).digest("hex");
  const known = Object.entries(files).find(([, [, sum]]) => sum === sha);
  if (known) return known[0];
  const file = name.replace("*", sha.slice(0, 16));
  const type = file.endsWith(".vtt") ? "text/vtt" : "application/vnd.apple.mpegurl";
  await shelf.putText(folder + file, text, type);
  files[file] = [Buffer.byteLength(text), sha];
  return file;
}
/** Lays the captions beside the video. `into.files` grows by what is new, `into.playlist` becomes the one that names them. */
export async function layCaptions(shelf: Shelf, into: Package): Promise<void> {
  const tracks: Track[] = [];
  for (const { language, lines } of into.tracks) {
    const vtt = await keep(shelf, into, [
      `captions/${language}-*.vtt`,
      captionFile(language, lines),
    ]);
    const list = captionPlaylist(vtt.replace("captions/", ""), into.ms); // they lie side by side
    tracks.push({ language, uri: await keep(shelf, into, [`captions/${language}-*.m3u8`, list]) });
  }
  const main = await shelf.text(into.folder + into.playlist);
  if (main === null) throw new Error("the main playlist is not in the store");
  into.playlist = await keep(shelf, into, ["master-*.m3u8", withCaptions(main, tracks)]);
}
