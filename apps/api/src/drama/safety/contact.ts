// What a reporter, a claimant or a staff member tells about themselves: AES-256-GCM, bound to the row it belongs to.
// SAFETY_KEY is a list "<id>:<64 hex digits>,…". The first key seals; every sealed value names its key, so an old one
// opens as long as its key stays in the list.
import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "node:crypto";
import { loadConfig } from "@tribe/policy";
import type { ClaimInput } from "@tribe/validators";
import { db } from "../../db";
import { deviceHash, Identity } from "../../identity/api";

interface Key {
  id: string;
  bytes: Buffer;
}
const KEY = /^([a-z0-9]{1,8}):([0-9a-f]{64})$/u;
/** Read at each use, because the contract is built without any configuration. */
function keys(): Key[] {
  return loadConfig("api")
    .SAFETY_KEY.split(",")
    .map((entry) => KEY.exec(entry.trim()))
    .filter((m) => m !== null)
    .map(([, id = "", hex = ""]) => ({ id, bytes: Buffer.from(hex, "hex") }));
}
/** Without a key nothing private is accepted. */
export const canSeal = (): boolean => keys().length > 0;

export function seal(text: string, row: string): Buffer {
  const [key] = keys();
  if (key === undefined) throw new Error("SAFETY_KEY is missing");
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key.bytes, iv).setAAD(Buffer.from(row));
  const body = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
  const id = Buffer.from(key.id);
  return Buffer.concat([Buffer.from([id.length]), id, iv, cipher.getAuthTag(), body]);
}

export function unseal(box: Buffer, row: string): string {
  const start = 1 + (box[0] ?? 0);
  const id = box.subarray(1, start).toString();
  const key = keys().find((k) => k.id === id);
  if (key === undefined) throw new Error("the key of this value is not in SAFETY_KEY");
  const plain = createDecipheriv("aes-256-gcm", key.bytes, box.subarray(start, start + 12))
    .setAAD(Buffer.from(row))
    .setAuthTag(box.subarray(start + 12, start + 28));
  return Buffer.concat([plain.update(box.subarray(start + 28)), plain.final()]).toString("utf8");
}

/** One keyed digest per key, the present key first; none when there is no key. */
export const marks = (purpose: string, text: string): Buffer[] =>
  keys().map((k) => createHmac("sha256", k.bytes).update(`${purpose}:${text}`).digest());

// An address is counted by a keyed hash that changes every day; the address itself is never stored.
const ownPepper = randomBytes(32);
export const addressKey = (address: string, day: string): string =>
  createHmac("sha256", keys()[0]?.bytes ?? ownPepper)
    .update(`${day}:${address}`)
    .digest("base64url");

/** The number whose code came back from this phone within the last ten minutes; undefined counts as well, and staff see it. */
export async function reachedAt(reach: ClaimInput["reach"]): Promise<string | undefined> {
  if (reach === undefined) return undefined;
  const sql = "select phone_sealed as phone from app.code_proof($1, $2) where purpose = 'claim'";
  const args = [reach.challengeId, deviceHash(reach.device)];
  const [proven] = (await db().query<{ phone: string }>(sql, args)).rows;
  return proven && new Identity(loadConfig("api").AUTH_PEPPER).phone(proven.phone);
}
