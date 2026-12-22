// AWS Signature Version 4, checked from the raw request the way an S3 server does it, in a header or in a signed address.
import { createHash, createHmac } from "node:crypto";
import type { IncomingMessage } from "node:http";

export const KEY_ID = "localtest";
export const SECRET = "localtestlocaltest";
/** A second key, as the edge has one. A real server needs this account before the tests run. */
export const EDGE_ID = "edgetest";
export const EDGE_SECRET = "edgetestedgetest";
export const REGION = "blr1";
const SECRETS = new Map([
  [KEY_ID, SECRET],
  [EDGE_ID, EDGE_SECRET],
]);

const sha = (text: string) => createHash("sha256").update(text).digest("hex");
const mac = (key: string | Buffer, text: string) => createHmac("sha256", key).update(text).digest();

interface Claim {
  who: string;
  signature: string;
  headers: string;
  date: string;
  payload: string;
}

/** The claim inside a signed address, unless its time is over. */
function fromAddress(query: URLSearchParams): Claim | undefined {
  const read = (name: string) => query.get("X-Amz-" + name) ?? "";
  const date = read("Date");
  const made = Date.parse(date.replace(/^(....)(..)(..T..)(..)(..Z)$/u, "$1-$2-$3:$4:$5"));
  const left = made + Number(read("Expires")) * 1000 - Date.now();
  if (Number.isNaN(left) || left <= 0) return;
  const [signature, headers] = [read("Signature"), read("SignedHeaders")];
  const who = read("Credential").split("/")[0] ?? "";
  return { who, signature, headers, date, payload: read("Content-Sha256") };
}
function fromHeader({ headers }: IncomingMessage): Claim | undefined {
  const form = /Credential=([^/]+)[^ ]+ ?SignedHeaders=([^,]+), ?Signature=([0-9a-f]{64})$/u;
  const [, who, names, signature] = form.exec(headers.authorization ?? "") ?? [];
  if (who === undefined || names === undefined || signature === undefined) return;
  const [date, payload] = [headers["x-amz-date"], headers["x-amz-content-sha256"]];
  return { who, signature, headers: names, date: String(date), payload: String(payload) };
}

/** The query as both sides sign it: sorted, and without the signature itself. */
function ordered(raw: string): string {
  return raw
    .split("&")
    .filter((pair) => pair !== "" && !pair.startsWith("X-Amz-Signature="))
    .map((pair) => (pair.includes("=") ? pair : pair + "="))
    .sort()
    .join("&");
}

/** Whose key signed this. Every signed header, the method, the path and the query must be exactly what was signed. */
export function signed(req: IncomingMessage): string | undefined {
  const [path = "", raw = ""] = (req.url ?? "").split("?");
  const address = new URLSearchParams(raw);
  const claim = address.has("X-Amz-Signature") ? fromAddress(address) : fromHeader(req);
  if (!claim) return undefined;
  const secret = SECRETS.get(claim.who);
  if (secret === undefined) return undefined;
  const query = ordered(raw);
  const headers = claim.headers.split(";").map((name) => `${name}:${String(req.headers[name])}\n`);
  const text = [req.method, path, query, headers.join(""), claim.headers, claim.payload].join("\n");
  const day = claim.date.slice(0, 8);
  const scope = `${day}/${REGION}/s3/aws4_request`;
  const input = ["AWS4-HMAC-SHA256", claim.date, scope, sha(text)].join("\n");
  const key = mac(mac(mac(mac("AWS4" + secret, day), REGION), "s3"), "aws4_request");
  return mac(key, input).toString("hex") === claim.signature ? claim.who : undefined;
}
