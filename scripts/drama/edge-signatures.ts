// TEST-DOUBLE(provider=cloudfront+bunny, paid=yes): the suppliers' own look at a signature, for edge-double.ts, the way both document it.
import { createHmac, createPublicKey, type KeyObject, timingSafeEqual, verify } from "node:crypto";
import type { Asked } from "../../apps/edge/check.ts";
import type { Settings } from "./purge-double.ts";

/** What a good signature opens: the path of the file, or null. */
export type Check = (asked: Asked, search: string) => string | null;

const now = () => Date.now() / 1000;
/** One value inside parsed JSON as text, "" when it is not there. */
function textAt(value: unknown, ...path: (string | number)[]): string {
  let at: unknown = value;
  for (const key of path) at = typeof at === "object" && at !== null ? Reflect.get(at, key) : "";
  return typeof at === "string" || typeof at === "number" ? String(at) : "";
}
const fromWeb = (text: string) =>
  Buffer.from(text.replaceAll("-", "+").replaceAll("_", "=").replaceAll("~", "/"), "base64");
const same = (a: string, b: string) =>
  a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** "*" is any text and "?" one character, each inside its own section (scheme, host, path, query). */
export function matches(pattern: string, value: string): boolean {
  const glob = pattern
    .replace(/[.+^${}()|[\]\\]/gu, "\\$&")
    .replaceAll("*", ".*")
    .replaceAll("?", ".");
  return new RegExp(`^${glob}$`, "su").test(value);
}
const WORDS = ["Policy", "Signature", "Key-Pair-Id", "Hash-Algorithm"];
/** CloudFront compares the address as it was sent, undecoded. The signature of a free address covers any query. */
function covers(resource: string, address: string, search: string): boolean {
  const [path = "", query = path.endsWith("*") ? "*" : ""] = resource.split("?");
  const values = search.split("&").filter((value) => !WORDS.includes(value.split("=")[0] ?? ""));
  return matches(path, address) && matches(query, values.join("&"));
}
/** The signed words stand in the address or, when one of them is missing there, in the cookies: so a thief may mix the two. */
function cloudFront(base: string, keyId: string, key: KeyObject): Check {
  return ({ uri, querystring, cookies }, search) => {
    const here = WORDS.every((name) => querystring[name]);
    const given = (name: string) =>
      (here ? querystring[name] : cookies[`CloudFront-${name}`])?.value ?? "";
    const policy = fromWeb(given("Policy"));
    const ours = given("Key-Pair-Id") === keyId && given("Hash-Algorithm") === "SHA256";
    if (!ours || !verify("sha256", policy, key, fromWeb(given("Signature")))) return null;
    const said: unknown = JSON.parse(policy.toString("utf8"));
    const one = (...path: string[]) => textAt(said, "Statement", 0, ...path);
    const alive = now() < Number(one("Condition", "DateLessThan", "AWS:EpochTime"));
    const single = textAt(said, "Statement", "length") === "1";
    if (!single || !alive) return null;
    return covers(one("Resource"), base + uri, search) ? uri : null;
  };
}
/** /bcdn_token=HS256-<token>&token_path=<folder>&<more signed values>&expires=<second>/<path> */
const SIGNED =
  /^\/bcdn_token=HS256-(?<token>[\w-]+)&token_path=(?<scope>[^&/]+)(?<more>(?:&[\w-]+=[^&/]*)*)&expires=(?<expires>\d+)(?<path>\/.*)$/u;
const decoded = (text: string) =>
  text.replace(/(?:%[\da-f]{2})+/giu, (code) =>
    Buffer.from(code.replaceAll("%", ""), "hex").toString(),
  );
function bunny(key: string): Check {
  return ({ uri }, search) => {
    const part = SIGNED.exec(uri)?.groups;
    if (!part) return null;
    const [allowed, more] = [decoded(textAt(part, "scope")), decoded(textAt(part, "more"))];
    const [expires, path] = [textAt(part, "expires"), textAt(part, "path")];
    const want = createHmac("sha256", key)
      .update([allowed, expires, "token_path=", allowed, more].join(""))
      .digest("base64url");
    const good = same(textAt(part, "token"), want) && now() < Number(expires);
    if (!good || search !== "") return null;
    return path.startsWith(allowed) ? path : null;
  };
}

export function checker(env: Settings): Check {
  const key = env.EDGE_SIGNING_KEY ?? "";
  if (env.EDGE_SUPPLIER === "bunny") return bunny(key);
  return cloudFront(
    env.EDGE_BASE_URL ?? "",
    env.EDGE_KEY_ID ?? "",
    createPublicKey(key.replaceAll("\\n", "\n")),
  );
}
