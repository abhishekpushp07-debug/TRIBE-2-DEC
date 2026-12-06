// Verifies a signed /api/v1/flags body (decision 0007), mirrored from mobile/src/flags/verify.ts. The same
// noble-ed25519 library mobile vendors; SHA-512 comes from WebCrypto. Anything short of a valid Ed25519 signature
// by a trusted key over a well-formed payload returns null, which callers treat as a failed fetch.
import { verifyAsync } from "@noble/ed25519";

import { trustedKeys } from "./trusted-keys.js";

function b64(s) {
  const bin = atob(s);
  return Uint8Array.from(bin, (ch) => ch.charCodeAt(0));
}

export async function verifyFlags(body, keys = trustedKeys) {
  try {
    const b = body;
    if (!b || b.signed !== true || b.alg !== "Ed25519" || typeof b.kid !== "string") return null;
    if (typeof b.payload !== "string" || typeof b.signature !== "string") return null;
    const key = Object.prototype.hasOwnProperty.call(keys, b.kid) ? keys[b.kid] : undefined;
    if (!key) return null;
    if (!(await verifyAsync(b64(b.signature), new TextEncoder().encode(b.payload), b64(key)))) return null;
    const p = JSON.parse(b.payload);
    if (!p || typeof p.flags !== "object" || p.flags === null) return null;
    if (!Object.values(p.flags).every((v) => typeof v === "boolean")) return null;
    return p;
  } catch {
    return null;
  }
}
