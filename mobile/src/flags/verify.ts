// Verifies a signed /api/v1/flags body (decision 0007). Pure TypeScript, testable in Node. Anything short of a valid
// Ed25519 signature by a trusted key over a well-formed payload returns null, which callers treat as a failed fetch.
import { hashes, verify as edVerify } from "./vendor/noble-ed25519";
import { sha512 } from "./sha512";
import { trustedKeys } from "./trusted_keys";

hashes.sha512 = sha512;

export type SignedFlags = { signed: boolean; alg: string | null; kid: string | null; payload: string; signature: string | null };
export type FlagsPayload = {
  registry_version: number;
  registry_digest: string;
  issued_at: string;
  context: { environment: string; campus: string | null; app_version: string | null };
  flags: Record<string, boolean>;
};

function b64(s: string): Uint8Array {
  const bin = atob(s);
  return Uint8Array.from(bin, (ch) => ch.charCodeAt(0));
}

export function verifyFlags(body: unknown, keys: Readonly<Record<string, string>> = trustedKeys): FlagsPayload | null {
  try {
    const b = body as SignedFlags;
    if (!b || b.signed !== true || b.alg !== "Ed25519" || typeof b.kid !== "string") return null;
    if (typeof b.payload !== "string" || typeof b.signature !== "string") return null;
    const key = Object.prototype.hasOwnProperty.call(keys, b.kid) ? keys[b.kid] : undefined;
    if (!key) return null;
    if (!edVerify(b64(b.signature), new TextEncoder().encode(b.payload), b64(key))) return null;
    const p = JSON.parse(b.payload) as FlagsPayload;
    if (!p || typeof p.flags !== "object" || p.flags === null) return null;
    if (!Object.values(p.flags).every((v) => typeof v === "boolean")) return null;
    return p;
  } catch {
    return null;
  }
}
