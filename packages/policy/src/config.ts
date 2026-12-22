// The one configuration registry (P002 K, REQ-1112/1113) for the API and the worker. Values come only from the
// environment (the platform's secret store injects secrets there). A missing required key stops the boot and is
// named; no value is ever printed.
type Key = { scope: "api" | "worker" | "both"; required?: boolean; secret?: boolean; default?: string };
export const REGISTRY = {
  DATABASE_URL: { scope: "both", required: true, secret: true },
  CA_CERT: { scope: "api", default: "", secret: true },
  PORT: { scope: "api", default: "8002" },
  HOST: { scope: "api", default: "127.0.0.1" },
  TRUST_PROXY_HOPS: { scope: "api", default: "" },
  CORS_ALLOWLIST: { scope: "api", default: "" },
  // Connections per API process. Every process also holds one for readiness, so (DB_POOL_MAX + 1) x processes, the
  // worker's and the migration's must stay under the database's max_connections less its 3 reserved ones. Behind a
  // transaction-mode pooler the same sum counts against the pooler's client limit instead: this API keeps no state on a
  // connection between transactions (identity is bound with set_config(..., true), no named statement, no LISTEN).
  DB_POOL_MAX: { scope: "api", default: "10" },
  DB_CONNECT_TIMEOUT_MS: { scope: "api", default: "1000" },
  DB_QUERY_TIMEOUT_MS: { scope: "api", default: "1000" },
  DB_IDLE_TIMEOUT_MS: { scope: "api", default: "30000" },
  RATE_LIMIT_PER_MIN: { scope: "api", default: "300" },                 // one account
  RATE_LIMIT_IP_PER_MIN: { scope: "api", default: "1200" },             // one address, where http.ts still counts addresses
  RATE_LIMIT_MAX_KEYS: { scope: "api", default: "10000" },
  LOG_SAMPLE: { scope: "api", default: "1" },                           // one fast good answer in this many is logged
  ACCESS_TOKEN_KEYS: { scope: "api", default: "", secret: true },       // "new,old": the first signs, both are accepted
  OUTBOX_POLL_MS: { scope: "worker", default: "100" },
  OUTBOX_BATCH: { scope: "worker", default: "20" },
  OUTBOX_LEASE_MS: { scope: "worker", default: "30000" },
  OUTBOX_REMOTE_TIMEOUT_MS: { scope: "worker", default: "10000" },
  OUTBOX_MAX_ATTEMPTS: { scope: "worker", default: "5" },
  OUTBOX_BACKOFF_MS: { scope: "worker", default: "500" },
  PROBE_PROVIDER_URL: { scope: "worker", default: "" },
  WORKER_CRASH_AFTER_REMOTE: { scope: "worker", default: "0" },
  // P007 / A02: one OIDC issuer (D-149: a local double in dev and preview). Empty values switch sign-in off (503).
  AUTH_SECRET: { scope: "api", default: "", secret: true },            // derives state, nonce and session tokens
  AUTH_CLIENTS: { scope: "api", default: "{}" },                        // {"client-id": ["tribe://…", "https://…/auth/callback"]}
  ISSUER_URL: { scope: "api", default: "" },                            // server-to-server (token endpoint)
  ISSUER_PUBLIC_URL: { scope: "api", default: "" },                     // what the browser opens
  ISSUER_ID: { scope: "api", default: "" },                             // the expected `iss`
  ISSUER_SIGNING_SECRET: { scope: "api", default: "", secret: true },  // HS256 key shared with the issuer double only
  WORKER_ID: { scope: "worker", default: "" },
  WORKER_POLL_MS: { scope: "worker", default: "500" },
  WORKER_HEARTBEAT_MS: { scope: "worker", default: "5000" },
  WORKER_GRACE_MS: { scope: "worker", default: "10000" },
  WORKER_LEASE_S: { scope: "worker", default: "60" },
} as const satisfies Record<string, Key>;
export type ConfigKey = keyof typeof REGISTRY;
export type Config = Record<ConfigKey, string>;
const LOOPBACK = new Set(["127.0.0.1", "::1", "localhost"]);
export const isLoopback = (host: string): boolean => LOOPBACK.has(host);

/** A whole number above zero, or a boot error that names the key and never prints the value. */
export function whole(cfg: Config, key: ConfigKey): number {
  const n = Number(cfg[key]);
  if (!Number.isSafeInteger(n) || n < 1 || String(n) !== cfg[key]) throw new Error(`Invalid ${key}`);
  return n;
}

// Without a hop count every viewer has the proxy's address, so only a loopback listener may leave it empty.
export function proxyTrust(value: string, host: string): number | "loopback" {
  if (value === "" && isLoopback(host)) return "loopback";
  const hops = Number(value);
  if (value === "" || !Number.isSafeInteger(hops) || hops < 0 || String(hops) !== value) {
    throw new Error("Invalid TRUST_PROXY_HOPS");
  }
  return hops;
}

export function loadConfig(scope: "api" | "worker", env: Record<string, string | undefined> = process.env): Config {
  const out = {} as Config;
  const missing: string[] = [];
  for (const [k, d] of Object.entries(REGISTRY) as [ConfigKey, Key][]) {
    if (d.scope !== scope && d.scope !== "both") continue;
    const value = Object.hasOwn(env, k) ? env[k] : undefined;
    // Trim only for the presence check. Whitespace can be part of a secret.
    if (d.required && !value?.trim()) missing.push(k);
    else out[k] = value || d.default || "";
  }
  if (missing.length) {
    console.error(JSON.stringify({ msg: "config_missing", keys: missing, note: "refusing to start; values are never printed" }));
    process.exit(78);
  }
  return out;
}
