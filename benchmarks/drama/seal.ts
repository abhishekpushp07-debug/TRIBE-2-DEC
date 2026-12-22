// VD-320.09: what sealing costs. One episode of 60 s in five qualities goes through the whole media line, open and sealed in
// turns, and the best time of each counts. Run it alone on a machine: node benchmarks/drama/seal.ts [seconds] [rounds]
import { loadavg } from "node:os";
import { test } from "node:test";
import * as dbs from "../../db/testdb.mjs";
import { clip, openShop } from "../../apps/worker/dist/test/media/shop.js";

const [seconds = 60, rounds = 2] = process.argv.slice(2).map(Number);
const load = Number((loadavg()[0] ?? 0).toFixed(1));
const { root, admin, put, next, row } = await openShop("sealcost", dbs);
const film = await clip(`${root}/film.mp4`, {
  size: "1080x1920",
  seconds,
  picture: "testsrc2",
});
const best = { open: Infinity, sealed: Infinity };
const bytes = { open: 0, sealed: 0 };
const more = (one: { open: number; sealed: number }) =>
  `${((100 * (one.sealed - one.open)) / one.open).toFixed(2)}%`;
await test("one episode, open and sealed in turns", async () => {
  for (let round = 0; round < rounds; round += 1)
    for (const kind of ["open", "sealed"] as const) {
      const s = await put(film);
      await admin.query("update app.episodes set number = 6 where id = $1", [s.episode]);
      const from = performance.now();
      const end = await next("long", {
        seal: kind === "sealed" ? "a seed for this run and nothing else" : "",
      });
      if (end !== "ready") throw new Error(end);
      best[kind] = Math.min(best[kind], performance.now() - from);
      bytes[kind] = Object.values((await row(s)).files ?? {}).reduce(
        (sum, [size]) => sum + size,
        0,
      );
    }
  console.log(
    JSON.stringify({
      evidence: "VD-320.09",
      seconds,
      open_s: Number((best.open / 1000).toFixed(1)),
      sealed_s: Number((best.sealed / 1000).toFixed(1)),
      time_more: more(best),
      open_bytes: bytes.open,
      sealed_bytes: bytes.sealed,
      size_more: more(bytes),
      load,
    }),
  );
});
