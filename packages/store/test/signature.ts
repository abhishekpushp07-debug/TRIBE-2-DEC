// AWS Signature Version 4, checked from the raw request the way an S3 server does it, in a header or in a signed address.
import { createHash, createHmac } from "node:crypto";
import type { IncomingMessage } from "node:http";

export const KEY_ID = "localtest";
export const SECRET = "localtestlocaltest";
export const REGION = "blr1";

const sha = (text: string) => createHash("sha256").update(text).digest("hex");
const mac = (key: string | Buffer, text: string) => createHmac("sha256", key).update(text).digest();

interface Claim {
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
  return { signature, headers, date, payload: read("Content-Sha256") };
}
function fromHeader({ headers }: IncomingMessage): Claim | undefined {
  const form = /SignedHeaders=([^,]+), ?Signature=([0-9a-f]{64})$/u;
  const [, names, signature] = form.exec(headers.authorization ?? "") ?? [];
  if (names === undefined || signature === undefined) return;
  const [date, payload] = [headers["x-amz-date"], headers["x-amz-content-sha256"]];
  return { signature, headers: names, date: String(date), payload: String(payload) };
}

/** Every signed header, the method, the path and the query must be exactly what was signed. */
export function signed(req: IncomingMessage): boolean {
  const [path = "", raw = ""] = (req.url ?? "").split("?");
  const address = new URLSearchParams(raw);
  const claim = address.has("X-Amz-Signature") ? fromAddress(address) : fromHeader(req);
  if (!claim) return false;
  const query = raw
    .split("&")
    .filter((pair) => pair !== "" && !pair.startsWith("X-Amz-Signature="))
    .map((pair) => (pair.includes("=") ? pair : pair + "="))
    .sort()
    .join("&");
  const headers = claim.headers.split(";").map((name) => `${name}:${String(req.headers[name])}\n`);
  const text = [req.method, path, query, headers.join(""), claim.headers, claim.payload].join("\n");
  const day = claim.date.slice(0, 8);
  const scope = `${day}/${REGION}/s3/aws4_request`;
  const input = ["AWS4-HMAC-SHA256", claim.date, scope, sha(text)].join("\n");
  const key = mac(mac(mac(mac("AWS4" + SECRET, day), REGION), "s3"), "aws4_request");
  return mac(key, input).toString("hex") === claim.signature;
}
