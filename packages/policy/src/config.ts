// The one configuration registry (P002 K, REQ-1112/1113) for the API and the worker. Values come only from the
// environment (the platform's secret store injects secrets there). A missing required key stops the boot and is
// named; no value is ever printed.
type Key = { scope: "api" | "worker" | "both"; required?: boolean; secret?: boolean; default?: string };
export const REGISTRY = {
  DATABASE_URL: { scope: "both", required: true, secret: true },
  PORT: { scope: "api", default: "8002" },
  HOST: { scope: "api", default: "127.0.0.1" },
  CORS_ALLOWLIST: { scope: "api", default: "" },
  RATE_LIMIT_PER_MIN: { scope: "api", default: "300" },
  RATE_LIMIT_MAX_KEYS: { scope: "api", default: "10000" },
  API_ENABLE_TEST_PROBE: { scope: "api", default: "0" },
  SHUTDOWN_GRACE_MS: { scope: "both", default: "10000" },
  WORKER_ID: { scope: "worker", default: "" },
  WORKER_POLL_MS: { scope: "worker", default: "500" },
  WORKER_HEARTBEAT_MS: { scope: "worker", default: "5000" },
  WORKER_GRACE_MS: { scope: "worker", default: "10000" },
  WORKER_LEASE_S: { scope: "worker", default: "60" },
} as const satisfies Record<string, Key>;
export type ConfigKey = keyof typeof REGISTRY;
export type Config = Record<ConfigKey, string>;
export function loadConfig(scope: "api" | "worker", env: Record<string, string | undefined> = process.env): Config {
  const out = {} as Config; const missing: string[] = [];
  for (const [k, d] of Object.entries(REGISTRY) as [ConfigKey, Key][]) {
    if (d.scope !== scope && d.scope !== "both") continue;
    const v = env[k];
    if (v === undefined || v === "") { if (d.required) missing.push(k); else out[k] = d.default ?? ""; } else out[k] = v;
  }
  if (missing.length) {
    console.error(JSON.stringify({ msg: "config_missing", keys: missing, note: "refusing to start; values are never printed" }));
    process.exit(78);
  }
  return out;
}
