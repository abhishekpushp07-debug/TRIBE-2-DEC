// Short made-up episodes that are hard on a conversion: a cut every half second, dark rooms with the grain of a phone's camera, a
// loud scene between quiet ones, a still card. Each comes from its number alone, so every machine converts the same ones.
import { ffmpeg } from "./files.ts";

const SIZE = "size=360x640:rate=30";
/** Scenes by their number: still, a slow pan, busy, and noise like rain or leaves. */
const scene = (n: number): string =>
  [
    `gradients=${SIZE}:seed=${n}:speed=0.002:nb_colors=5`,
    `smptehdbars=${SIZE},scroll=h=0.004:v=0.002`,
    `testsrc2=${SIZE},rotate=${n % 7}`,
    `life=${SIZE}:mold=12:ratio=0.3:seed=${n + 1}:life_color=0xd0c0a0:mold_color=0x604030,gblur=1.2`,
  ][n % 4] ?? "";
const DARK = "eq=brightness=-0.32:contrast=0.55:saturation=0.6,noise=alls=9:allf=t";

export const KINDS = [
  "fast cuts",
  "a dark room",
  "one loud scene",
  "cuts in the dark",
  "a still card",
];
/** The scenes of one episode as [number, seconds, dark]. */
function plot(n: number): [number, number, boolean][] {
  const cuts = (each: number, dark: boolean): [number, number, boolean][] =>
    Array.from({ length: Math.round(12 / each) }, (_, i) => [n * 5 + i, each, dark]);
  const plots: [number, number, boolean][][] = [
    cuts(0.5, false),
    [[n * 4 + 1, 12, true]],
    [
      [n * 4, 6, false],
      [n * 4 + 3, 3, false],
      [n * 4 + 1, 3, false],
    ],
    cuts(1.5, true),
    [[n * 4, 12, false]],
  ];
  return plots[n % KINDS.length] ?? [];
}

export async function episode(n: number, file: string): Promise<void> {
  const scenes = plot(n);
  const parts = scenes.map(
    ([kind, seconds, dark], i) =>
      `${scene(kind)},trim=duration=${seconds}${dark ? `,${DARK}` : ""},setsar=1,format=yuv420p[s${i}]`,
  );
  const joined = `${scenes.map((_, i) => `[s${i}]`).join("")}concat=n=${scenes.length}[v]`;
  const voice = `anoisesrc=color=pink:amplitude=0.4:seed=${n + 1},tremolo=f=${3 + (n % 4)}:d=0.8[a]`;
  await ffmpeg(
    `-filter_complex ${[...parts, joined, voice].join(";")} -map [v] -map [a] -t 12 -c:v libx264 -preset ultrafast -crf 14 -c:a aac ${file}`,
  );
}
