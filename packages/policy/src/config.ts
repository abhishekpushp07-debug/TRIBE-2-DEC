// The one configuration registry (P002 K, REQ-1112/1113) for the API and the worker. Values come only from the
// environment (the platform's secret store injects secrets there). A missing required key stops the boot and is
// named; no value is ever printed.
type Key = { scope: "api" | "worker" | "both"; required?: boolean; secret?: boolean; default?: string };
export const REGISTRY = {
  DATABASE_URL: { scope: "both", required: true, secret: true },
  CA_CERT: { scope: "both", default: "", secret: true },
  PORT: { scope: "api", default: "8002" },
  HOST: { scope: "api", default: "127.0.0.1" },
  TRUST_PROXY_HOPS: { scope: "api", default: "" },
  CORS_ALLOWLIST: { scope: "api", default: "" },
  // The header in which the edge names the caller's state or city, for the list of phones. The edge must overwrite what a caller
  // sends in it. Empty: the list names no place.
  PLACE_HEADER: { scope: "api", default: "" },
  // Connections per API process. Every process also holds one for readiness, so (DB_POOL_MAX + DB_STUDIO_POOL_MAX + 1) x
  // processes, the worker's and the migration's must stay under the database's max_connections less its 3 reserved ones. Behind a
  // transaction-mode pooler the same sum counts against the pooler's client limit instead: this API keeps no state on a
  // connection between transactions (identity is bound with set_config(..., true), no named statement, no LISTEN).
  DB_POOL_MAX: { scope: "api", default: "10" },
  DB_STUDIO_POOL_MAX: { scope: "api", default: "4" },                   // the Studio's own, open only while creators ask
  DB_CONNECT_TIMEOUT_MS: { scope: "api", default: "1000" },
  DB_QUERY_TIMEOUT_MS: { scope: "api", default: "1000" },
  DB_IDLE_TIMEOUT_MS: { scope: "api", default: "30000" },
  RATE_LIMIT_PER_MIN: { scope: "api", default: "300" },                 // one account
  RATE_LIMIT_IP_PER_MIN: { scope: "api", default: "1200" },             // one address, where http.ts still counts addresses
  RATE_LIMIT_MAX_KEYS: { scope: "api", default: "10000" },
  LOG_SAMPLE: { scope: "api", default: "1" },                           // one fast good answer in this many is logged
  // The first signs, all are accepted. A key is replaced in three rollouts, because two machines run different values during
  // each: "old,new", then "new,old", then, ten minutes later, "new".
  ACCESS_TOKEN_KEYS: { scope: "api", default: "", secret: true },
  OUTBOX_POLL_MS: { scope: "worker", default: "100" },
  OUTBOX_BATCH: { scope: "worker", default: "4" },                      // jobs of one topic in one worker's hands at once
  OUTBOX_LEASE_MS: { scope: "worker", default: "30000" },
  OUTBOX_REMOTE_TIMEOUT_MS: { scope: "worker", default: "10000" },
  OUTBOX_MAX_ATTEMPTS: { scope: "worker", default: "5" },
  OUTBOX_BACKOFF_MS: { scope: "worker", default: "500" },
  PROBE_PROVIDER_URL: { scope: "worker", default: "" },
  WORKER_CRASH_AFTER_REMOTE: { scope: "worker", default: "0" },
  // Phone and PIN sign-in. The pepper keys every phone, code and PIN hash: losing it loses every account's sign-in. 32
  // characters or more. The first makes, all of them open. It is replaced in three rollouts of the API and the worker:
  // "1:old,2:new", then "2:new,1:old", then "2:new". Going to the second at once gives one number two accounts. The last
  // waits until no account has phone_key 1: a person who did not sign in since the second is not found without the old one. A
  // phone that signed in before the second enters its PIN once after the last: its long login shows the old one.
  AUTH_PEPPER: { scope: "both", default: "", secret: true },
  SMS_DAILY_LIMIT: { scope: "api", default: "20000" },                  // codes the whole app sends in a day; then one alert and no more
  SMS_PROVIDER: { scope: "both", default: "" },                         // "http", or "test": sends nothing, and never on a public host
  // The worker's suppliers in the order they are asked, "first,second", each over https, and their keys in the same order.
  SMS_URL: { scope: "worker", default: "" },
  SMS_API_KEY: { scope: "worker", default: "", secret: true },
  REVIEW_PHONE: { scope: "api", default: "", secret: true },            // the store reviewer's number …
  REVIEW_CODE: { scope: "api", default: "", secret: true },             // … and its fixed code; no SMS is queued for it
  // VD-201: any S3-type object store. One empty value switches uploads off (503); the API still starts.
  STORE_ENDPOINT: { scope: "both", default: "" },
  STORE_REGION: { scope: "both", default: "" },
  STORE_BUCKET: { scope: "both", default: "" },
  STORE_KEY_ID: { scope: "both", default: "", secret: true },
  STORE_SECRET: { scope: "both", default: "", secret: true },
  PUSH_TOKEN_KEYS: { scope: "both", default: "", secret: true },        // "new,old", 32 characters or more: the first seals push addresses, all open them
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
  // Drama safety (plan 07, phase 7). Without a key a report that carries a contact is refused (503), never stored readable.
  SAFETY_KEY: { scope: "api", default: "", secret: true },              // 64 hex digits: contacts and claimants
  GRIEVANCE_NAME: { scope: "api", default: "" },                        // the officer the law asks for; empty until named
  GRIEVANCE_EMAIL: { scope: "api", default: "" },
  GRIEVANCE_PHONE: { scope: "api", default: "" },
  GRIEVANCE_ADDRESS: { scope: "api", default: "" },
  // The live page (VD-913). What is not set shows as unknown there.
  DATABASE_ROOM_GB: { scope: "worker", default: "0" },                  // the size of the database's disk
  WATCHER_URL: { scope: "worker", default: "" },                        // https://<host at another supplier>, no path
  WATCHER_KEY: { scope: "both", default: "", secret: true },            // 32 characters or more, the watcher's too: signs the picture and staff's passes
  WORKER_ID: { scope: "worker", default: "" },
  WORKER_POLL_MS: { scope: "worker", default: "500" },
  WORKER_HEARTBEAT_MS: { scope: "worker", default: "5000" },
  WORKER_GRACE_MS: { scope: "worker", default: "10000" },
  WORKER_LEASE_S: { scope: "worker", default: "60" },
  WORKER_ROLE: { scope: "worker", default: "quick" },                   // quick, or media: conversion in its own process (VD-207)
  MEDIA_WORK_DIR: { scope: "worker", default: "/tmp/tribe-media" },     // job folders; the disk a conversion may fill
  MEDIA_KEEP_FREE: { scope: "worker", default: "10" },                  // percent of that disk that stays free; a job that needs it waits
  MEDIA_STORE_DIR: { scope: "worker", default: "" },                    // a folder in place of the object store, for local work and tests
  MEDIA_UNCAGED: { scope: "worker", default: "" },                      // 1 only for local work: tools may share the worker's user and network
  JUDGE_MODEL_PATH: { scope: "worker", default: "" },                   // made by scripts/drama/fetch-judge-model.sh; without it every file waits for a person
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
