// What a reporter or claimant tells about themselves: AES-256-GCM under SAFETY_KEY, bound to the row it belongs to.
import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "node:crypto";
import { loadConfig } from "@tribe/policy";

/** The key, or null when it is missing or is not 64 hex digits: then nothing private is accepted. */
function keyNow(): Buffer | null {
  const key = Buffer.from(loadConfig("api").SAFETY_KEY, "hex");
  return key.length === 32 ? key : null;
}
export const canSeal = (): boolean => keyNow() !== null;
function need(): Buffer {
  const key = keyNow();
  if (key === null) throw new Error("SAFETY_KEY is missing");
  return key;
}

export function seal(text: string, row: string): Buffer {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", need(), iv).setAAD(Buffer.from(row));
  const body = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]);
}

export function unseal(box: Buffer, row: string): string {
  const plain = createDecipheriv("aes-256-gcm", need(), box.subarray(0, 12))
    .setAAD(Buffer.from(row))
    .setAuthTag(box.subarray(12, 28));
  return Buffer.concat([plain.update(box.subarray(28)), plain.final()]).toString("utf8");
}

// An address is counted by a keyed hash that changes every day; the address itself is never stored.
const ownPepper = randomBytes(32);
export const addressKey = (address: string, day: string): string =>
  createHmac("sha256", keyNow() ?? ownPepper)
    .update(`${day}:${address}`)
    .digest("base64url");
