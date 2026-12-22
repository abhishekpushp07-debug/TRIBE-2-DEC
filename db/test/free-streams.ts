// The finished streams of a drama as the converter lays them out: five qualities in segments of six seconds, and captions. Each
// file holds its own name instead of pictures and sound. A hundred written journeys go through them, each file from the edge.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { json } from "node:stream/consumers";
import { fileURLToPath } from "node:url";
import { built } from "./drama-lab.ts";
import { store } from "./edge-lab.ts";
import type { AgePass, Drama } from "./free-lab.ts";

const WIDTHS = [540, 360, 480, 720, 1080];
/** Episodes of the fixtures are 90 seconds long. */
const SEGMENTS = 15;
const names = Array.from({ length: SEGMENTS }, (_, i) => `${String(i).padStart(3, "0")}.m4s`);
const text = (...lines: string[]): string => `${lines.join("\n")}\n`;
const HEAD = ["#EXTM3U", "#EXT-X-VERSION:7"];
const { mainPlaylist } = await built("apps/worker/dist/src/media/playlist.js");
const told = WIDTHS.map((w) => {
  const [h, peak, average] = [(w * 16) / 9, w * 2000, w * 1500];
  return { w, h, peak, average, codecs: "avc1.64001f,mp4a.40.2" };
});
/** The converter's own playlist, with a captions line in front of the qualities. */
const MASTER = String(mainPlaylist(told, 30)).replace(
  "#EXT-X-STREAM-INF:",
  `#EXT-X-MEDIA:TYPE=SUBTITLES,GROUP-ID="captions",NAME="Hindi",LANGUAGE="hi",URI="captions/hi.m3u8"\n$&`,
);
const QUALITY = text(
  ...HEAD,
  "#EXT-X-TARGETDURATION:6",
  "#EXT-X-PLAYLIST-TYPE:VOD",
  '#EXT-X-MAP:URI="init.mp4"',
  ...names.flatMap((name) => ["#EXTINF:6.000,", name]),
  "#EXT-X-ENDLIST",
);
const CAPTIONS = text(
  ...HEAD,
  "#EXT-X-TARGETDURATION:90",
  "#EXTINF:90.000,",
  "hi.vtt",
  "#EXT-X-ENDLIST",
);

/** The streams of the first five episodes, over the plain files of the fixtures. */
export async function putStreams(drama: Drama): Promise<void> {
  for (const { package: pack } of drama.episodes.slice(0, 5)) {
    const put = (path: string, said = `${pack}:${path}`) =>
      store.putJson(["p", drama.id, pack, path].join("/"), said);
    await put("master.m3u8", MASTER);
    await put("captions/hi.m3u8", CAPTIONS);
    await put("captions/hi.vtt", `WEBVTT\n\nNOTE ${pack}:captions/hi.vtt\n`);
    for (const w of WIDTHS) {
      await put(`${w}/index.m3u8`, QUALITY);
      for (const name of ["init.mp4", ...names]) await put(`${w}/${name}`);
    }
  }
}

const SCRIPT = fileURLToPath(new URL("../../scripts/drama/load/free-journeys.ts", import.meta.url));
/** Two groups of dramas: for everybody, and for the holder of the age pass. */
export type Groups = Record<"dramas" | "grown", readonly Drama[]>;
/** What the viewers of all journeys met, and how many files came to them. */
export interface Met {
  journeys: number;
  ended: number;
  plays: number;
  plays_ended: number;
  error_cards: number;
  files: number;
}
export async function walk(edge: string, of: Groups, pass: AgePass): Promise<Met> {
  const child = spawn(process.execPath, [SCRIPT], { stdio: ["pipe", "pipe", "inherit"] });
  const [dramas, grown] = [of.dramas, of.grown].map((group) => group.map(({ id }) => id));
  child.stdin.end(JSON.stringify({ edge, dramas, grown, age_pass: pass }));
  const met: unknown = await json(child.stdout);
  assert.ok(isMet(met), "the journeys were made");
  return met;
}
const isMet = (value: unknown): value is Met => value instanceof Object && "plays_ended" in value;
