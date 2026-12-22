// The contracts that the apps in people's hands were built from. What the last two of them hold stays as it is. When no
// app uses one any more, its file is deleted.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { breaks } from "./breaks.ts";

const KEPT = 2;

/** The saved contracts by their number, the oldest first. */
export function savedContracts(folder: string): string[] {
  const saved = join(folder, "saved");
  if (!existsSync(saved)) return [];
  return readdirSync(saved)
    .filter((name) => /^\d{4}\.json$/u.test(name))
    .toSorted();
}

/** Each way in which `now` breaks one of the last two saved contracts of this folder. */
export function brokenPromises(folder: string, now: unknown): string[] {
  return savedContracts(folder)
    .slice(-KEPT)
    .flatMap((name) => {
      const before: unknown = JSON.parse(readFileSync(join(folder, "saved", name), "utf8"));
      return breaks(before, now).map((line) => `${line}, but saved/${name} promises it`);
    });
}
