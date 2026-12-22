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
  // VD-301 (plan 07): the video edge. An empty supplier switches playback off. The purge keys are the worker's only.
  EDGE_SUPPLIER: { scope: "both", default: "" },                        // cloudfront or bunny
  EDGE_BASE_URL: { scope: "both", default: "" },                        // https://<edge host>, no path
  EDGE_KEY_ID: { scope: "api", default: "" },                           // CloudFront's public key id
  EDGE_SIGNING_KEY: { scope: "api", default: "", secret: true },       // RSA 2048 PEM, or Bunny's token key
  VIEWER_TICKET_KEYS: { scope: "api", default: "", secret: true },     // VD-311: "new" or "new,old", 32 characters or more each
  EDGE_PURGE_TARGET: { scope: "worker", default: "" },                  // CloudFront's distribution id
  EDGE_PURGE_KEY_ID: { scope: "worker", default: "" },                  // the AWS access key id
  EDGE_PURGE_SECRET: { scope: "worker", default: "", secret: true },   // its secret, or Bunny's API key
  EDGE_PURGE_URL: { scope: "worker", default: "" },                     // only to aim at a local double
  WORKER_ID: { scope: "worker", default: "" },
  WORKER_POLL_MS: { scope: "worker", default: "500" },
  WORKER_HEARTBEAT_MS: { scope: "worker", default: "5000" },
  WORKER_GRACE_MS: { scope: "worker", default: "10000" },
  WORKER_LEASE_S: { scope: "worker", default: "60" },
} as const satisfies Record<string, Key>;
export type ConfigKey = keyof typeof REGISTRY;
export type Config = Record<ConfigKey, string>;
// An unset count preserves local forwarding. Never pass an arbitrary environment string to Express.
export function proxyTrust(value: string): number | "loopback" {
  if (value === "") return "loopback";
  const hops = Number(value);
  if (!Number.isSafeInteger(hops) || hops < 0 || String(hops) !== value) {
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
