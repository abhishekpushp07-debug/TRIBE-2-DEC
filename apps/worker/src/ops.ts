// P004 M/S operator commands (REQ-1311, REQ-1321): `node apps/worker/dist/src/ops.js metrics`
//   `node apps/worker/dist/src/ops.js replay <job id> --by <operator> --reason "<why>"` (audited; dead jobs only)
//   `… change-clock <kind> --hours <n> --from <yyyy-mm-dd> --by <operator> --reason "<the law>"` (a new dated legal clock, audited; VD-705.02)
//   `… take-back <drama> --by <operator> --reason "<why>"` (every grant of a drama the platform removed, in small steps, audited)
//   `… empty-words <language>` (the 100 words of the week that found nothing; plan 07, VD-417.12)
//   `… mark release --what "<version>" --by <operator>` (a mark on the live page; also setting, alert, episode; VD-913.10)
import { Pool } from "pg";
import { loadConfig, systemClock } from "@tribe/policy";
import { Outbox } from "./outbox";
import { emptyWords } from "./feed/search-staff";
import { changeClock } from "./safety/clocks";
import { takeBackAll } from "./grants";
import { firstAdmins } from "./safety/first-admins";
import { loadKnown } from "./safety/match";
import { mark } from "./watch/live-marks";
/** One line for each command, so that two works that add one stand beside each other. */
const COMMANDS = [
  "metrics",
  "replay <job id> --by <operator> --reason <why>",
  "first-admins <account> <name> <account> <name>",
  "load-known <list> --file <hashes, one a line>",
  "check-log",
  "change-clock <kind> --hours <n> --from <yyyy-mm-dd> --by <operator> --reason <the law>",
  "take-back <drama> --by <operator> --reason <why>",
  "empty-words <language>",
  "mark release|setting|alert|episode --what <words> --by <operator>",
];
const cfg = loadConfig("worker");
const [cmd, id] = process.argv.slice(2); const arg = (k: string) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };
const pool = new Pool({ connectionString: cfg.DATABASE_URL, application_name: "tribe-ops", max: 1 });
const ob = new Outbox(pool, systemClock, "ops-cli", {}, { leaseMs: 0, batch: 0, maxAttempts: 0, backoffMs: 0 });
(async () => {
  if (cmd === "metrics") console.log(JSON.stringify(await ob.metrics()));
  else if (cmd === "replay" && id && arg("--by") && arg("--reason")) { const ok = await ob.replay(id, String(arg("--by")), String(arg("--reason"))); console.log(JSON.stringify({ replayed: ok })); process.exitCode = ok ? 0 : 1; }
  else if (cmd === "take-back" && id && arg("--by") && arg("--reason")) console.log(JSON.stringify({ takenBack: await takeBackAll(ob, { drama: id, by: String(arg("--by")), reason: String(arg("--reason")) }) }));
  else if (cmd === "empty-words" && id) console.log(JSON.stringify(await emptyWords({ pool, worker: "ops-cli" }, id)));
  else if (cmd === "first-admins") console.log(JSON.stringify(await firstAdmins(pool, process.argv.slice(3))));
  else if (cmd === "load-known" && id && arg("--file")) console.log(JSON.stringify({ loaded: await loadKnown(pool, id, String(arg("--file"))) }));
  else if (cmd === "mark" && id && arg("--what") && arg("--by")) { await mark(pool, { kind: id, what: String(arg("--what")), who: String(arg("--by")) }); console.log(JSON.stringify({ marked: true })); }
  else if (cmd === "change-clock" && id && ["--hours", "--from", "--by", "--reason"].every(arg)) console.log(JSON.stringify(await changeClock(ob, { category: id, hours: Number(arg("--hours")), from: String(arg("--from")), by: String(arg("--by")), reason: String(arg("--reason")) })));
  else if (cmd === "check-log") { const { rows } = await ob.tx("ops.check-log", (c) => c.query("select problem, line, seq from app.check_log() limit 1000")); console.log(JSON.stringify(rows)); process.exitCode = rows.length ? 1 : 0; }
  else { console.error(`usage: ops.js ${COMMANDS.join(" | ")}`); process.exitCode = 2; }
  await pool.end();
})();
