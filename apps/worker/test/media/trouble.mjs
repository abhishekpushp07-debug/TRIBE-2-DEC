// Trouble that comes from the machine and not from the file: a tool that somebody kills, and a disk that is full.
import { mkdir, readFile } from "node:fs/promises";
import { setTimeout as pause } from "node:timers/promises";
import { run } from "../../dist/test/media/files.js";

/** What /proc says about one process; nothing once it has ended. @param {string} id @param {string} what */
async function about(id, what) {
  const [told] = await Promise.allSettled([readFile(`/proc/${id}/${what}`, "utf8")]);
  return told.status === "fulfilled" ? told.value : "";
}
/** The ids of a tool that runs below a process of ours. @param {string} tool @param {string} id @returns {Promise<string[]>} */
async function below(tool, id) {
  if ((await about(id, "comm")).trim() === tool) return [id];
  const children = (await about(id, `task/${id}/children`)).split(" ").filter(Boolean);
  return (await Promise.all(children.map((child) => below(tool, child)))).flat();
}
/** Kills the next tool of one kind that this test starts, as the machine does when its memory runs out.
 * @param {"ffmpeg" | "ffprobe"} tool */
export async function killNext(tool) {
  for (let i = 0; i < 5000; i++) {
    const [id] = await below(tool, String(process.pid));
    if (id !== undefined) return process.kill(Number(id), "SIGKILL");
    await pause(2);
  }
  throw new Error(`no ${tool} was seen in time`);
}

const CONVERT = new URL("on-a-small-disk.mjs", import.meta.url).pathname;
/** Converts a film in a folder on a disk of so many KB and tells how it ended. The disk is gone with its process.
 * @param {string} film @param {"first" | "rest"} which @param {{ kb: number; promised?: number }} disk */
export async function onSmallDisk(film, which, { kb, promised = 0 }) {
  const at = `${film}-${kb}-${which}`;
  await mkdir(at);
  const line = `mount -t tmpfs -o size=${kb}k,mode=711 none ${at} && exec "$@"`;
  const inside = ["-c", line, "sh", process.execPath, CONVERT, film, which, at, String(promised)];
  return (await run("unshare", ["--mount", "sh", ...inside])).stdout.trim();
}
