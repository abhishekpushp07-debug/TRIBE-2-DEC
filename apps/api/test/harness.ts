// Black-box harness: spawn the built API as a real process on a free port and capture every log line.
import { spawn, type ChildProcess } from "node:child_process";
import { createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { createServer } from "node:net";
import { join } from "node:path";
import type { Pool } from "pg";
export const MAIN = join(__dirname, "..", "src", "main.js");
export async function freePort(): Promise<number> {
  return new Promise((ok) => { const s = createServer(); s.listen(0, "127.0.0.1", () => { const a = s.address(); s.close(() => ok(typeof a === "object" && a ? a.port : 0)); }); });
}
export type Api = { url: string; logs: string[]; proc: ChildProcess; exited: Promise<number | null>; stop: () => Promise<void> };
export async function startApi(env: Record<string, string | undefined> = {}, waitReady = true): Promise<Api> {
  const port = await freePort();
  const full: Record<string, string> = {};
  for (const [k, v] of Object.entries({ ...process.env, PORT: String(port), HOST: "127.0.0.1", API_ENABLE_TEST_PROBE: "1",
    CORS_ALLOWLIST: "https://allowed.example.invalid", RATE_LIMIT_PER_MIN: "600", RATE_LIMIT_IP_PER_MIN: "2400", RATE_LIMIT_MAX_KEYS: "1000", ...env })) if (v !== undefined) full[k] = v;
  // This compatibility option belongs to the parent test harness only.
  const entry = full.API_ENABLE_TEST_PROBE === "1" ? join(__dirname, "..", "src", "testing", "probe.module.js") : MAIN;
  delete full.API_ENABLE_TEST_PROBE;
  const proc = spawn(process.execPath, [entry], { env: full, stdio: ["ignore", "pipe", "pipe"] });
  const logs: string[] = [];
  const grab = (b: Buffer) => logs.push(...b.toString().split("\n").filter(Boolean));
  proc.stdout!.on("data", grab); proc.stderr!.on("data", grab);
  const exited = new Promise<number | null>((ok) => proc.on("exit", (c) => ok(c)));
  const url = `http://127.0.0.1:${port}`;
  if (waitReady) {
    for (let i = 0; i < 200; i++) {
      if (logs.some((l) => l.includes('"msg":"listening"'))) break;
      if (proc.exitCode !== null) break;
      await new Promise((r) => setTimeout(r, 50));
    }
  }
  return { url, logs, proc, exited, stop: async () => { if (proc.exitCode === null) { proc.kill("SIGTERM"); await exited; } } };
}

/** A signed-in phone, made in the database as sign-in makes one. The same name twice is two phones of one account. */
export async function member(user: Pool, name = randomUUID()): Promise<{ token: string; accountId: string; sessionId: string }> {
  const token = randomBytes(32).toString("base64url");
  const row = (await user.query("select account_id, session_id from app.sign_in('https://issuer.test',$1,null,$2,false,3600)",
    [name, createHash("sha256").update(token).digest()])).rows[0];
  return { token, accountId: row.account_id, sessionId: row.session_id };
}

// TEST-DOUBLE(provider=payments-webhook, paid=yes): the provider is paid; its signature scheme is reproduced here.
/** Test-double signer (P004 O): HMAC-SHA256 over `${t}.${raw}`; no real provider keys exist in this repo. */
export function signProbe(secret: string, t: number, raw: Buffer | string): string { return `t=${t},v1=${createHmac("sha256", secret).update(`${t}.`).update(raw).digest("hex")}`; }
export function verifyProbe(secret: string, header: string | undefined, raw: Buffer | undefined, now: Date, toleranceS = 300): boolean {
  if (!secret || !header || !raw) return false;
  const m = /^t=(\d{1,12}),v1=([0-9a-f]{64})$/.exec(header); if (!m) return false;
  if (Math.abs(now.getTime() / 1000 - Number(m[1])) > toleranceS) return false;
  const want = Buffer.from(signProbe(secret, Number(m[1]), raw).split("v1=")[1]!, "hex");
  return timingSafeEqual(want, Buffer.from(m[2]!, "hex"));
}
