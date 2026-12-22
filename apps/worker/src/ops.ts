// P004 M/S operator commands (REQ-1311, REQ-1321): `node apps/worker/dist/src/ops.js metrics`
//   `node apps/worker/dist/src/ops.js replay <job id> --by <operator> --reason "<why>"` (audited; dead jobs only)
//   `… take-out "<word>" --by <operator> --reason "<why>"` (out of trending words and suggestions in all spellings, audited)
//   `… empty-words <language>` (the 100 words of the week that found nothing; plan 07, VD-417.12 and VD-419.06)
import { Pool } from "pg";
import { loadConfig, systemClock } from "@tribe/policy";
import { Outbox } from "./outbox";
import { emptyWords, takeOut } from "./feed/search-staff";
const cfg = loadConfig("worker");
const [cmd, id] = process.argv.slice(2); const arg = (k: string) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };
const pool = new Pool({ connectionString: cfg.DATABASE_URL, application_name: "tribe-ops", max: 1 });
const ob = new Outbox(pool, systemClock, "ops-cli", {}, { leaseMs: 0, batch: 0, maxAttempts: 0, backoffMs: 0 });
(async () => {
  if (cmd === "metrics") console.log(JSON.stringify(await ob.metrics()));
  else if (cmd === "replay" && id && arg("--by") && arg("--reason")) { const ok = await ob.replay(id, String(arg("--by")), String(arg("--reason"))); console.log(JSON.stringify({ replayed: ok })); process.exitCode = ok ? 0 : 1; }
  else if (cmd === "take-out" && id && arg("--by") && arg("--reason")) { await takeOut({ pool, worker: "ops-cli" }, { text: id, by: String(arg("--by")), reason: String(arg("--reason")) }); console.log(JSON.stringify({ out: id })); }
  else if (cmd === "empty-words" && id) console.log(JSON.stringify(await emptyWords({ pool, worker: "ops-cli" }, id)));
  else { console.error("usage: ops.js metrics | replay <job id> --by <operator> --reason <why>\n       ops.js take-out <word> --by <operator> --reason <why> | empty-words <language>"); process.exitCode = 2; }
  await pool.end();
})();
