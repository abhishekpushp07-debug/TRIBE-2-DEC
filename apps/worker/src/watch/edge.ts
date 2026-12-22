// VD-307: emptying the edge, one function for both suppliers. Requests as documented in December 2026: CloudFront's
// CreateInvalidation (signed with AWS Signature Version 4) and Bunny's Purge URL.
import { createHash, createHmac } from "node:crypto";
import { type Config, systemClock } from "@tribe/policy";

/**
 * Empties everything under these folders ("p/<drama>/" or "p/<drama>/<package>/"). True: the supplier says that it is done; false:
 * it has the order and works on it. The same `reference` and folders again are the same order, asked about once more.
 */
export type Purge = (
  folders: readonly string[],
  reference: string,
  signal?: AbortSignal,
) => Promise<boolean>;
export type PurgeConfig = Pick<
  Config,
  | "EDGE_SUPPLIER"
  | "EDGE_BASE_URL"
  | "EDGE_PURGE_TARGET"
  | "EDGE_PURGE_KEY_ID"
  | "EDGE_PURGE_SECRET"
  | "EDGE_PURGE_URL"
>;

interface Call {
  method: "GET" | "POST";
  url: string;
  type: string;
  body: string;
  /** What a service with one address for everything is asked to do. */
  target?: string;
}
interface Login {
  id: string;
  secret: string;
  region: string;
  service: string;
}
const sha256 = (text: string) => createHash("sha256").update(text).digest("hex");
const hmac = (key: string | Buffer, text: string) =>
  createHmac("sha256", key).update(text).digest();

/** AWS Signature Version 4 over the host, the content type, the date and the target. */
export function signV4(call: Call, login: Login, at: Date): Record<string, string> {
  const url = new URL(call.url);
  const time = at.toISOString().replace(/[-:]|\.\d{3}/gu, "");
  const day = time.slice(0, 8);
  const scope = `${day}/${login.region}/${login.service}/aws4_request`;
  const target: Record<string, string> =
    call.target === undefined ? {} : { "x-amz-target": call.target };
  const signed = { "content-type": call.type, host: url.host, "x-amz-date": time, ...target };
  const names = Object.keys(signed).join(";");
  const lines = [
    call.method,
    url.pathname,
    url.searchParams.toString(),
    ...Object.entries(signed).map(([name, value]) => `${name}:${value}`),
    "",
    names,
    sha256(call.body),
  ];
  const text = ["AWS4-HMAC-SHA256", time, scope, sha256(lines.join("\n"))].join("\n");
  let key = hmac(`AWS4${login.secret}`, day);
  for (const part of [login.region, login.service, "aws4_request"]) key = hmac(key, part);
  const signature = hmac(key, text).toString("hex");
  const authorization = `AWS4-HMAC-SHA256 Credential=${login.id}/${scope}, SignedHeaders=${names}, Signature=${signature}`;
  return { "content-type": call.type, "x-amz-date": time, ...target, authorization };
}

async function send(url: string, init: RequestInit): Promise<string> {
  const answer = await fetch(url, init);
  const text = await answer.text();
  if (!answer.ok) throw new Error(`the edge answered the purge with ${answer.status}`);
  return text;
}

function cloudFront(cfg: PurgeConfig): Purge {
  const login = {
    id: cfg.EDGE_PURGE_KEY_ID,
    secret: cfg.EDGE_PURGE_SECRET,
    region: "us-east-1",
    service: "cloudfront",
  };
  const host = cfg.EDGE_PURGE_URL || "https://cloudfront.amazonaws.com";
  const url = `${host}/2020-05-31/distribution/${cfg.EDGE_PURGE_TARGET}/invalidation`;
  return async (folders, reference, signal) => {
    const items = folders.map((f) => `<Path>/${f}*</Path>`).join("");
    const body =
      '<?xml version="1.0" encoding="UTF-8"?><InvalidationBatch xmlns="http://cloudfront.amazonaws.com/doc/2020-05-31/">' +
      `<CallerReference>${reference}</CallerReference>` +
      `<Paths><Items>${items}</Items><Quantity>${folders.length}</Quantity></Paths></InvalidationBatch>`;
    const headers = signV4(
      { method: "POST", url, type: "text/xml", body },
      login,
      systemClock.now(),
    );
    const text = await send(url, { method: "POST", headers, body, ...(signal && { signal }) });
    return text.includes("<Status>Completed</Status>");
  };
}

function bunny(cfg: PurgeConfig): Purge {
  const host = cfg.EDGE_PURGE_URL || "https://api.bunny.net";
  return async (folders, _reference, signal) => {
    for (const folder of folders) {
      const target = encodeURIComponent(`${cfg.EDGE_BASE_URL}/${folder}*`);
      const headers = { AccessKey: cfg.EDGE_PURGE_SECRET };
      await send(`${host}/purge?url=${target}&async=false`, {
        method: "POST",
        headers,
        ...(signal && { signal }),
      });
    }
    return true; // async=false: it answers when it is done
  };
}

export function needEdge(cfg: PurgeConfig, names: readonly (keyof PurgeConfig)[]): void {
  for (const name of names) if (!cfg[name]) throw new Error(`Invalid ${name}`);
}

/** Null: no edge, so nothing was ever public. A missing setting stops the worker by its name. */
export function openPurge(cfg: PurgeConfig): Purge | null {
  switch (cfg.EDGE_SUPPLIER) {
    case "":
      return null;
    case "cloudfront":
      needEdge(cfg, [
        "EDGE_BASE_URL",
        "EDGE_PURGE_TARGET",
        "EDGE_PURGE_KEY_ID",
        "EDGE_PURGE_SECRET",
      ]);
      return cloudFront(cfg);
    case "bunny":
      needEdge(cfg, ["EDGE_BASE_URL", "EDGE_PURGE_SECRET"]);
      return bunny(cfg);
    default:
      throw new Error("Invalid EDGE_SUPPLIER");
  }
}
