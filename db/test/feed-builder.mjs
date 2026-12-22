// The worker's builder of the lists in a process of its own, as it runs beside the API: one build for each message, which says
// how many minutes from now. Answers how long it took.
import pg from "pg";
import { buildFeed } from "../../apps/worker/dist/src/feed/build.js";

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 2 });
process.on("message", (minute) => {
  const start = performance.now();
  const now = new Date(Date.now() + Number(minute) * 60_000);
  void buildFeed({ pool, worker: "w-1" }, now).then(() => {
    process.send?.(performance.now() - start);
  });
});
