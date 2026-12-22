// VD-301: the delivery adapter. One call signs a folder until a moment, whatever the supplier. Formats as documented in
// December 2026: CloudFront "signed URL that uses a custom policy", Bunny "advanced token authentication" in path form.
import { createHmac, createPrivateKey, type KeyObject, sign } from "node:crypto";
import type { Config } from "@tribe/policy";

export interface Signed {
  /** The folder at the edge, ending in "/". */
  base: string;
  /** Added to every request under `base`; empty when the supplier signs inside the path. */
  query: string;
}
/**
 * Signs every file under `folder` ("p/<drama>/" or "p/<drama>/<package>/") until a Unix second. `number` is the pass's own
 * number, inside the signed part, by which the block list names it. A shared free address has none.
 */
export type Signer = (folder: string, until: number, number?: string) => Signed;
export type EdgeConfig = Pick<
  Config,
  "EDGE_SUPPLIER" | "EDGE_BASE_URL" | "EDGE_KEY_ID" | "EDGE_SIGNING_KEY"
>;

const LOCAL = ["127.0.0.1", "[::1]", "localhost"];
export function edgeOrigin(value: string): string {
  const url = URL.parse(value);
  const plain = url?.protocol === "http:" && LOCAL.includes(url.hostname);
  if (url?.origin !== value || (url.protocol !== "https:" && !plain)) {
    throw new Error("Invalid EDGE_BASE_URL");
  }
  return value;
}

/** RSA only: its signature is the same in every process, so a free address is one cacheable text. ECDSA's is not. */
function rsaKey(pem: string): KeyObject {
  let key: KeyObject | undefined;
  try {
    key = createPrivateKey(pem.replaceAll("\\n", "\n"));
  } catch {
    throw new Error("Invalid EDGE_SIGNING_KEY");
  }
  if (key.asymmetricKeyType !== "rsa") throw new Error("Invalid EDGE_SIGNING_KEY");
  return key;
}

// CloudFront's own replacements for the three characters a query string cannot hold.
const WEB: Record<string, string> = { "+": "-", "=": "_", "/": "~" };
const webText = (bytes: Buffer) => bytes.toString("base64").replace(/[+=/]/gu, (c) => WEB[c] ?? c);

function cloudFront(origin: string, keyId: string, pem: string): Signer {
  if (!/^[A-Z0-9]{8,32}$/u.test(keyId)) throw new Error("Invalid EDGE_KEY_ID");
  const key = rsaKey(pem);
  return (folder, until, number) => {
    const base = `${origin}/${folder}`;
    const mark = number === undefined ? "" : `v=${number}`;
    const Resource = `${base}*${mark && `?${mark}`}`;
    const statement = { Resource, Condition: { DateLessThan: { "AWS:EpochTime": until } } };
    const policy = Buffer.from(JSON.stringify({ Statement: [statement] }));
    const signature = webText(sign("sha256", policy, key));
    const proof = `Policy=${webText(policy)}&Signature=${signature}&Key-Pair-Id=${keyId}&Hash-Algorithm=SHA256`;
    return { base, query: mark ? `${mark}&${proof}` : proof };
  };
}

function bunny(origin: string, key: string): Signer {
  if (key.length < 16) throw new Error("Invalid EDGE_SIGNING_KEY");
  return (folder, until, number) => {
    const path = `/${folder}`;
    const mark = number === undefined ? "" : `&v=${number}`; // a parameter like any other: signed, in the order of its name
    const text = `${path}${until}token_path=${path}${mark}`;
    const token = createHmac("sha256", key).update(text).digest("base64url");
    const scope = `token_path=${encodeURIComponent(path)}${mark}&expires=${until}`;
    return { base: `${origin}/bcdn_token=HS256-${token}&${scope}${path}`, query: "" };
  };
}

/**
 * VD-322.02: Safari's own player, and most TVs, ask for the files of a playlist by their relative names, and a query is lost on the
 * way. So the token stands in the path, before the folder it opens: /t/<end>.<names in the folder>.<number or 0>.<token>/. Our
 * edge function checks it (apps/edge/path-form.ts) with a key that comes out of the signing key, and takes it away before the
 * cache, so a file is kept once.
 */
function pathForm(origin: string, key: string): Signer {
  return (folder, until, number = "0") => {
    const names = folder.split("/").length - 1;
    const text = `${until}.${names}.${number}`;
    const token = createHmac("sha256", key).update(`${text}/${folder}`).digest("base64url");
    return { base: `${origin}/t/${text}.${token}/${folder}`, query: "" };
  };
}
/** The edge function gets this and never the signing key; one cannot be made back into the other. */
export const pathKey = (signingKey: string): string =>
  createHmac("sha256", signingKey).update("tribe path form 1").digest("hex");

/** The signer whose addresses keep their token in the path. Bunny's are of that kind anyway. */
export function openPathEdge(cfg: EdgeConfig): Signer | null {
  if (cfg.EDGE_SUPPLIER !== "cloudfront") return openEdge(cfg);
  return pathForm(edgeOrigin(cfg.EDGE_BASE_URL), pathKey(cfg.EDGE_SIGNING_KEY));
}

/** Null: no edge is configured. A bad setting throws by its name, never its value. */
export function openEdge(cfg: EdgeConfig): Signer | null {
  switch (cfg.EDGE_SUPPLIER) {
    case "":
      return null;
    case "cloudfront":
      return cloudFront(edgeOrigin(cfg.EDGE_BASE_URL), cfg.EDGE_KEY_ID, cfg.EDGE_SIGNING_KEY);
    case "bunny":
      return bunny(edgeOrigin(cfg.EDGE_BASE_URL), cfg.EDGE_SIGNING_KEY);
    default:
      throw new Error("Invalid EDGE_SUPPLIER");
  }
}
