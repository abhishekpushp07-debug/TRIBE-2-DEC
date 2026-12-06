// Retry policy for the API client (Tribe 11 P4, REQ-17/18). Pure: no Expo imports, so it runs under `node --test`.
// - **One key per user action:** a state-changing call gets one `Idempotency-Key`, and every automatic retry reuses it,
//   so the server runs the action once.
// - **When to retry:** a 429/503 shed (`rate_limited`, `overloaded`, Tribe 12's `endpoint_fenced`) or a 409
//   `idempotency_in_progress`, waiting at
//   least `Retry-After` plus jitter; and a network failure, only where the key makes that safe (not the code requests,
//   where a resend would send a new code). At most 2 retries; then the caller shows "Try again in a moment".
// - **Not retried:** a long `Retry-After` (the code limits answer in minutes), and every other answer.

export const MAX_RETRIES = 2;
export const MAX_WAIT_S = 10;
export const BUSY_CODES = new Set(["rate_limited", "overloaded", "idempotency_in_progress", "endpoint_fenced"]); // T12: a fence
export const NO_NETWORK_RETRY = new Set(["/email/request", "/methods/email/request"]);

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-";

export function newIdempotencyKey(rand: () => number = Math.random): string {
  let out = "";
  for (let i = 0; i < 32; i++) out += ALPHABET[Math.floor(rand() * ALPHABET.length) % ALPHABET.length];
  return out;
}

export type Attempt = { status: number; code?: string; retryAfter: number | null };

/** Milliseconds to wait before the next try, or null for "don't retry this answer". */
export function retryWaitMs(a: Attempt, path: string, rand: () => number = Math.random): number | null {
  const jitter = (base: number) => Math.round(base * (1 + 0.5 * rand()));
  if (a.status === 0) return NO_NETWORK_RETRY.has(path) ? null : jitter(500);
  const busy = (a.status === 429 || a.status === 503 || a.status === 409) && a.code !== undefined && BUSY_CODES.has(a.code);
  if (!busy) return null;
  const after = a.retryAfter ?? 1;
  return after > MAX_WAIT_S ? null : jitter(after * 1000);
}

/** Runs `send` and retries it per the policy. `busy` is true when the last answer was still a shed or in progress. */
export async function withRetry<T extends Attempt>(
  path: string,
  send: () => Promise<T>,
  sleep: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
  rand: () => number = Math.random,
): Promise<{ last: T; tries: number; busy: boolean }> {
  let last = await send();
  let tries = 1;
  while (tries <= MAX_RETRIES) {
    const wait = retryWaitMs(last, path, rand);
    if (wait === null) break;
    await sleep(wait);
    last = await send();
    tries++;
  }
  const busy = last.code !== undefined && BUSY_CODES.has(last.code);
  return { last, tries, busy };
}
