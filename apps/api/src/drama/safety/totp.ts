// The six digits of an authenticator app: RFC 6238, SHA-1, 30 second steps, as every such app does it.
import { createHmac, timingSafeEqual } from "node:crypto";

export const STEP_SECONDS = 30;
export function codeAt(secret: Buffer, step: number): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const mac = createHmac("sha1", secret).update(counter).digest();
  const at = (mac.at(-1) ?? 0) & 15;
  return String((mac.readUInt32BE(at) & 0x7f_ff_ff_ff) % 1_000_000).padStart(6, "0");
}

/** The step whose code this is, one step of slow or fast clock allowed; null when none fits. */
export function stepOf(secret: Buffer, code: string, now: Date): number | null {
  const today = Math.floor(now.getTime() / 1000 / STEP_SECONDS);
  const given = Buffer.from(code);
  const fits = (step: number): boolean => {
    const right = Buffer.from(codeAt(secret, step));
    return right.length === given.length && timingSafeEqual(right, given);
  };
  return [today - 1, today, today + 1].find(fits) ?? null;
}

const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
/** The address an authenticator app reads from a QR code. */
export function otpauth(name: string, secret: Buffer): string {
  const bits = Array.from(secret, (b) => b.toString(2).padStart(8, "0")).join("");
  const letters = (bits.match(/.{1,5}/gu) ?? []).map((five) =>
    BASE32.charAt(Number.parseInt(five.padEnd(5, "0"), 2)),
  );
  return `otpauth://totp/Staff:${name}?secret=${letters.join("")}&issuer=Staff`;
}
