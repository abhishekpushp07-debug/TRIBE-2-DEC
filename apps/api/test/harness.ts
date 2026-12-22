// Black-box harness: spawn the built API as a real process on a free port and capture every log line.
import { spawn, type ChildProcess } from "node:child_process";
import { createServer } from "node:net";
import { join } from "node:path";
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
