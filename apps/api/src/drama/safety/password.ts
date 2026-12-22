// Staff passwords: Argon2id with 19 MiB and 2 passes, from Node's own crypto.
import { type Argon2Parameters, argon2, randomBytes, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const run = promisify<"argon2id", Argon2Parameters, Buffer>(argon2);
const COST = { memory: 19_456, passes: 2, parallelism: 1, tagLength: 32 };
const HEAD = "$argon2id$v=19$m=19456,t=2,p=1$";

export async function hashOf(password: string): Promise<string> {
  const nonce = randomBytes(16);
  const tag = await run("argon2id", { ...COST, message: password, nonce });
  return `${HEAD}${nonce.toString("base64url")}$${tag.toString("base64url")}`;
}

/** Without a stored hash the same work is done for nothing, so the time tells nobody whether a name exists. */
export async function fits(password: string, stored: string | null): Promise<boolean> {
  const [nonce = "", right = ""] = (stored ?? "").slice(HEAD.length).split("$");
  const salt = stored === null ? randomBytes(16) : Buffer.from(nonce, "base64url");
  const tag = await run("argon2id", { ...COST, message: password, nonce: salt });
  const known = Buffer.from(right, "base64url");
  return known.length === tag.length && timingSafeEqual(known, tag);
}
