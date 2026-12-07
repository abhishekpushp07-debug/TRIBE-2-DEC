import { Pool } from "pg";
let pool: Pool | null = null;
export function db(url?: string): Pool {
  if (!pool) {
    pool = new Pool({ connectionString: url, application_name: "tribe-api", max: 10, connectionTimeoutMillis: 1000, idleTimeoutMillis: 30_000, query_timeout: 1000 });
    // An idle client whose server connection drops emits "error"; unhandled, that would crash the API.
    pool.on("error", (e: Error & { code?: string }) => process.stdout.write(JSON.stringify({ t: new Date().toISOString(), msg: "db_idle_error", code: e.code ?? "error" }) + "\n"));
  }
  return pool;
}
export async function closeDb(): Promise<void> { if (pool) { await pool.end().catch(() => {}); pool = null; } }
