// VD-208.14. A picture that stands for more than ten seconds, black or frozen: its creator is told, and nothing is stopped.
// The judge's own pass leaves all this needs: one print a second, and the seconds in which the picture changed.
import { readFile } from "node:fs/promises";
import { join } from "node:path";

/** Takes one picture a second and notes each in which a block of 8x8 moved by five levels since the last such change. A person
 * who only breathes moves more than that; one picture that is encoded again and again moves less. */
export const CHANGES =
  `mpdecimate=hi=${64 * 5}:lo=${32 * 5}:frac=0.1:max=0,metadata=add:key=moved:value=1,` +
  "metadata=print:file=moved.txt,nullsink";
const LONGEST = 10;
/** Of 16 for black and 235 for white. */
const DARK = 24;
const PRINT = 16 * 16;

/** BLACK or FROZEN, each with the second where it begins and the second where it ends. */
export async function stills(dir: string, seconds: number): Promise<string[]> {
  const prints = await readFile(join(dir, "judged.gray"));
  const text = await readFile(join(dir, "moved.txt"), "utf8");
  const end = Math.min(prints.length / PRINT, Math.round(seconds * 10) / 10);
  const changes = [...text.matchAll(/pts_time:(\S+)/gu)].map(([, at]) => Math.round(Number(at)));
  return changes.flatMap((from, i) => {
    const to = changes[i + 1] ?? end;
    if (to - from <= LONGEST) return [];
    const print = prints.subarray(from * PRINT, (from + 1) * PRINT);
    return [`${print.every((cell) => cell <= DARK) ? "BLACK" : "FROZEN"} ${from} ${to}`];
  });
}
