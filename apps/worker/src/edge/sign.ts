// The signature that CloudFront asks for every call to its key value store: AWS Signature Version 4A, an elliptic key worked out of
// the login and good in every region. Checked against the supplier's published example (edge-list.test.mjs).
import {
  createECDH,
  createHash,
  createHmac,
  createPrivateKey,
  type KeyObject,
  sign,
} from "node:crypto";

const NAME = "AWS4-ECDSA-P256-SHA256";
export interface KeyLogin {
  id: string;
  key: KeyObject;
  service: string;
}
interface Call {
  method: string;
  url: string;
  body: string;
}
const sha256 = (text: string) => createHash("sha256").update(text).digest("hex");

/** The key of a login is the same in every process. One login in four thousand million has none; that one stops the worker at once. */
export function signingKey(id: string, secret: string): KeyObject {
  const label = Buffer.from(`${NAME}\0${id}\u0001`);
  const text = Buffer.concat([Buffer.from([0, 0, 0, 1]), label, Buffer.from([0, 0, 1, 0])]);
  const found = createHmac("sha256", `AWS4A${secret}`).update(text).digest("hex");
  const number = (BigInt(`0x${found}`) + 1n).toString(16).padStart(64, "0");
  const curve = createECDH("prime256v1");
  curve.setPrivateKey(number, "hex");
  const web = (bytes: Buffer) => bytes.toString("base64url");
  const [x, y] = [curve.getPublicKey().subarray(1, 33), curve.getPublicKey().subarray(33)];
  const d = web(Buffer.from(number, "hex"));
  const key = { kty: "EC", crv: "P-256", d, x: web(x), y: web(y) };
  return createPrivateKey({ format: "jwk", key });
}

/** The headers of a call with a JSON body or none. The path is written in code once more, as this supplier checks it. */
export function signV4A(
  { method, url, body }: Call,
  login: KeyLogin,
  at: Date,
): Record<string, string> {
  const { host, pathname } = new URL(url);
  const time = at.toISOString().replace(/[-:]|\.\d{3}/gu, "");
  const scope = `${time.slice(0, 8)}/${login.service}/aws4_request`;
  const signed = {
    "content-type": "application/json",
    "x-amz-date": time,
    "x-amz-region-set": "*",
  };
  const lines = Object.entries({ ...signed, host }).toSorted(([a], [b]) => (a < b ? -1 : 1));
  const names = lines.map(([name]) => name).join(";");
  const asked = [
    method,
    encodeURIComponent(pathname).replaceAll("%2F", "/"),
    "",
    ...lines.map(([name, value]) => `${name}:${value}`),
    "",
    names,
    sha256(body),
  ].join("\n");
  const text = Buffer.from([NAME, time, scope, sha256(asked)].join("\n"));
  const signature = sign("sha256", text, login.key).toString("hex");
  const authorization = `${NAME} Credential=${login.id}/${scope}, SignedHeaders=${names}, Signature=${signature}`;
  return { ...signed, authorization };
}
