// VD-121: text only the API and the worker can read, for values the database must hold but not know (AES-256-GCM).
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";

const IV = 12;
const TAG = 16;

interface Secret {
  readonly key: number;
  readonly secret: string;
}
/**
 * AUTH_PEPPER: one secret, or "2:new,1:old" while it is being replaced. The first is today's; the rest only open what they
 * once closed. A secret without a number is number 1. The number is kept beside every hash, so old rows can be found.
 */
export function pepperSecrets(setting: string): readonly Secret[] {
  const secrets = setting.split(",").map((part): Secret => {
    const [, number = "1", secret = ""] = /^(?:(\d{1,4}):)?(.*)$/su.exec(part) ?? [];
    return { key: Number(number), secret };
  });
  const keys = new Set(secrets.map(({ key }) => key));
  const short = secrets.some(({ key, secret }) => key < 1 || secret.length < 32);
  if (short || keys.size !== secrets.length) throw new Error("Invalid AUTH_PEPPER");
  return secrets;
}

/** One key per purpose, all from the one secret. */
export function deriveKey(secret: string, purpose: string): Buffer {
  return Buffer.from(hkdfSync("sha256", secret, "", "tribe:" + purpose, 32));
}

/** base64url of iv, tag and ciphertext. The purpose is authenticated through its own key. */
export function seal(secret: string, purpose: string, text: string): string {
  const iv = randomBytes(IV);
  const cipher = createCipheriv("aes-256-gcm", deriveKey(secret, purpose), iv);
  const body = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64url");
}

/** Throws when the text was changed, or sealed with another secret or for another purpose. */
export function unseal(secret: string, purpose: string, sealed: string): string {
  const bytes = Buffer.from(sealed, "base64url");
  const key = deriveKey(secret, purpose);
  const open = createDecipheriv("aes-256-gcm", key, bytes.subarray(0, IV), { authTagLength: TAG });
  open.setAuthTag(bytes.subarray(IV, IV + TAG));
  return Buffer.concat([open.update(bytes.subarray(IV + TAG)), open.final()]).toString("utf8");
}

/** Opens a text sealed with any of the secrets of AUTH_PEPPER. The last one's refusal is the answer. */
export function unsealAny(setting: string, purpose: string, sealed: string): string {
  const open = ([first, ...rest]: readonly Secret[]): string => {
    try {
      return unseal(first?.secret ?? "", purpose, sealed);
    } catch (error) {
      if (rest.length === 0) throw error;
      return open(rest);
    }
  };
  return open(pepperSecrets(setting));
}
