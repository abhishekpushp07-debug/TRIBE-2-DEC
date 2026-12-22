// D-241. The ten-minute access token: checked in memory, so a signed-in read needs no session lookup.
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export { EndedSessions } from "./ended.ts";

const LIFE_MS = 600_000;
const MIN_KEY = 32;
// A loopback process without a setting signs for itself alone; its tokens end with it.
const own = randomBytes(MIN_KEY).toString("hex");

export interface Access {
  readonly accountId: string;
  readonly sessionId: string;
  readonly generation: number;
  readonly shared: boolean;
}
export interface Issued {
  readonly accessToken: string;
  readonly accessExpiresAt: string;
}
/** One or two keys, "new,old". The first signs and both are accepted, so a key can be replaced without a sign-out. */
export function accessKeys(setting: string, loopback: boolean): readonly string[] {
  if (setting === "" && loopback) return [own];
  const keys = setting.split(",");
  if (keys.length > 2 || keys.some((key) => key.length < MIN_KEY)) {
    throw new Error("Invalid ACCESS_TOKEN_KEYS");
  }
  return keys;
}

// The prefix keeps a signature made for anything else with the same key from being an access token.
function mac(key: string, payload: string): Buffer {
  return createHmac("sha256", key)
    .update("access." + payload)
    .digest();
}

/** account.session.generation.shared.expiry.signature. The token never outlives its session. */
export function issueAccess(
  keys: readonly string[],
  who: Access,
  time: { now: Date; sessionEnds: Date },
): Issued {
  const [key] = keys;
  if (key === undefined) throw new Error("Invalid ACCESS_TOKEN_KEYS");
  const ends = Math.min(time.now.getTime() + LIFE_MS, time.sessionEnds.getTime());
  const shared = who.shared ? 1 : 0;
  const payload = [who.accountId, who.sessionId, who.generation, shared, ends].join(".");
  return {
    accessToken: payload + "." + mac(key, payload).toString("base64url"),
    accessExpiresAt: new Date(ends).toISOString(),
  };
}

/** The signature is checked first, so only text this API signed is ever read. */
export function readAccess(keys: readonly string[], token: string, now: Date): Access | null {
  const end = token.lastIndexOf(".");
  const payload = token.slice(0, end);
  const given = Buffer.from(token.slice(end + 1), "base64url");
  const signed = keys.some((key) => {
    const want = mac(key, payload);
    return given.length === want.length && timingSafeEqual(given, want);
  });
  if (!signed) return null;
  const [accountId = "", sessionId = "", generation, shared, ends] = payload.split(".");
  if (Number(ends) <= now.getTime()) return null;
  return { accountId, sessionId, generation: Number(generation), shared: shared === "1" };
}
