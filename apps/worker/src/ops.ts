// P004 M/S operator commands (REQ-1311, REQ-1321): `node apps/worker/dist/src/ops.js metrics`
//   `node apps/worker/dist/src/ops.js replay <job id> --by <operator> --reason "<why>"` (audited; dead jobs only)
//   `node apps/worker/dist/src/ops.js sweep-keys [--batch <n>]` (D-146: expired idempotency keys now, audited per batch)
import { Pool } from "pg";
import { loadConfig, systemClock } from "@tribe/policy";
import { Outbox, sweepExpiredKeys } from "./outbox";
const cfg = loadConfig("worker");
const [cmd, id] = process.argv.slice(2); const arg = (k: string) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };
const pool = new Pool({ connectionString: cfg.DATABASE_URL, application_name: "tribe-ops", max: 1 });
const ob = new Outbox(pool, systemClock, "ops-cli", {}, { leaseMs: 0, batch: 0, maxAttempts: 0, backoffMs: 0 });
(async () => {
  if (cmd === "metrics") console.log(JSON.stringify(await ob.metrics()));
  else if (cmd === "replay" && id && arg("--by") && arg("--reason")) { const ok = await ob.replay(id, String(arg("--by")), String(arg("--reason"))); console.log(JSON.stringify({ replayed: ok })); process.exitCode = ok ? 0 : 1; }
  else if (cmd === "sweep-keys") {
    const b = process.argv.includes("--batch") ? String(arg("--batch") ?? "") : String(cfg.OUTBOX_SWEEP_BATCH);  // "--batch" with no value is an error
    if (!/^[1-9]\d{0,4}$/.test(b) || Number(b) > 10_000) { console.error("sweep-keys: --batch must be a whole number from 1 to 10000"); process.exitCode = 2; }
    else console.log(JSON.stringify(await sweepExpiredKeys(ob, Number(b))));
  }
  else { console.error("usage: ops.js metrics | replay <job id> --by <operator> --reason <why> | sweep-keys [--batch <n>]"); process.exitCode = 2; }
  await pool.end();
})();
