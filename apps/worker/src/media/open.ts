// VD-209. A look at the cage from the inside, before the first stranger's file is opened in it.
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { caged, words } from "./cage.ts";

const LIMITS = { cpuS: 20, wallS: 60, memoryMb: 1500, fileMb: 1 };

/** What a tool still shares with the worker: nothing when all is well. */
export async function openings(root: string): Promise<("user" | "network")[]> {
  const dir = await mkdtemp(join(root, "look-"));
  const read = async (file: string) => {
    const args = words(`-nostdin -v error -f data -i ${file} -map 0 -c copy -f data pipe:1`);
    return (await caged({ tool: "ffmpeg", args, dir, limits: LIMITS })).stdout;
  };
  try {
    const user = /^Uid:\s+(\d+)/mu.exec(await read("/proc/self/status"))?.[1];
    const cards = (await read("/proc/self/net/dev")).match(/^\s*\S+(?=:)/gmu) ?? [];
    const found: ("user" | "network")[] = [];
    if (user === undefined || user === String(process.getuid?.())) found.push("user");
    if (cards.some((name) => name.trim() !== "lo")) found.push("network");
    return found;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
