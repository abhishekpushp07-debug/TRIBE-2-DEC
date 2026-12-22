// VD-520: phone push addresses at rest. PUSH_TOKEN_KEYS is "new,old": the first key seals, every key opens, and the id
// beside a sealed address names its key, so keys can change without touching the phones.
import { createHash } from "node:crypto";
import { seal, unseal } from "./seal/api";

const PURPOSE = "push";
const list = (keys: string) =>
  keys
    .split(",")
    .filter((key) => key.length >= 32)
    .map((secret) => ({
      secret,
      id: createHash("sha256").update(secret).digest("hex").slice(0, 8),
    }));

/** Null while no key is set: no address is taken then. */
export function sealAddress(
  keys: string,
  address: string,
): { key_id: string; sealed: string } | null {
  const [first] = list(keys);
  return first === undefined
    ? null
    : { key_id: first.id, sealed: seal(first.secret, PURPOSE, address) };
}
/** Null when its key is gone. */
export function openAddress(keys: string, kept: { key_id: string; sealed: string }): string | null {
  const key = list(keys).find(({ id }) => id === kept.key_id);
  return key === undefined ? null : unseal(key.secret, PURPOSE, kept.sealed);
}
