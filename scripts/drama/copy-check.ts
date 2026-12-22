// VD-711.05. Changed copies by other accounts through the whole line, from the upload to ready: how many of each kind are held.
//   node scripts/drama/copy-check.ts <works>     thirty works are the 300 files of the plan
// The worker must be built. It works in a database and a folder of its own and removes both.
import { loadavg } from "node:os";
import { test } from "node:test";
import { one, openShop } from "../../apps/worker/dist/test/media/shop.js";
import { CHANGES, copies, film, kinds } from "../../db/test/clips.ts";
import { song, tool, wav } from "../../db/test/songs.ts";
import * as dbs from "../../db/testdb.mjs";

const [works = 30] = process.argv.slice(2).map(Number);
const SECONDS = 40;
const { root, admin, put, next } = await openShop("check", dbs);
const X264 = "-c:v libx264 -preset ultrafast -c:a aac -shortest".split(" ");

/** Sends one video as a phone does, upright and with sound, and says whether its episode is held when it is ready. */
async function send(film: string, voice: number, change = "null"): Promise<boolean> {
  const heard = await wav(`${root}/voice.wav`, song(voice, SECONDS));
  const file = `${root}/sent.mp4`;
  await tool("-i", film, "-i", heard, "-vf", `${change},scale=360:640,fps=12`, ...X264, file);
  const { asset, episode } = await put(file);
  const end = await next();
  const sql =
    "select e.held from app.episodes e join app.fingerprints f on f.media_id = $2 and f.compared_at is not null where e.id = $1";
  const { held } = await one<{ held: boolean }>(admin, sql, [episode, asset]);
  if (end !== "ready") throw new Error(`a file ended as ${end}`);
  return held;
}

test("copies by other accounts are held before they are ready", async () => {
  const held: Record<string, number> = {};
  for (let work = 1; work <= works; work++) {
    const [small = ""] = await copies(root, film(100 + work, SECONDS), ["original"]);
    if (await send(small, 100 + work)) throw new Error("the work itself is held");
    for (const [kind, name] of Object.entries(kinds(work))) {
      const voice = kind === "dubbed sound" ? 5000 + work : 100 + work;
      const caught = await send(small, voice, CHANGES[name]?.filter);
      held[kind] = (held[kind] ?? 0) + Number(caught);
    }
    const all = Object.values(held).reduce((a, b) => a + b, 0);
    console.log(
      JSON.stringify({ works: work, files: work * 10, all, ...held, load: loadavg()[0] }),
    );
  }
});
