// TEST-DOUBLE(provider=cloudfront+bunny, paid=yes): how both suppliers take a purge, for edge-double.ts: the login, the folders, and
// the answer that says whether it is finished.
import { createHash, createHmac } from "node:crypto";
import type { IncomingMessage } from "node:http";

export type Settings = Record<string, string | undefined>;
interface Purge {
  folders: string[];
  /** CloudFront: the same reference with the same folders is the same purge, asked about again. */
  reference: string;
}
/** What a purge names, or null when its login is wrong. */
export async function purged(req: IncomingMessage, url: URL, env: Settings): Promise<Purge | null> {
  let body = "";
  for await (const part of req) body += String(part);
  return env.EDGE_SUPPLIER === "bunny" ? atBunny(req, url, env) : atCloudFront(req, body, env);
}
function atBunny(req: IncomingMessage, url: URL, env: Settings): Purge | null {
  if (req.headers.accesskey !== env.EDGE_PURGE_SECRET) return null;
  return { folders: [new URL(url.searchParams.get("url") ?? "").pathname], reference: "" };
}
function atCloudFront(req: IncomingMessage, body: string, env: Settings): Purge | null {
  const target = `/2020-05-31/distribution/${env.EDGE_PURGE_TARGET ?? ""}/invalidation`;
  const ours = signedByAws(req, body, { env, service: "cloudfront" });
  if (req.url !== target || !ours) return null;
  const folders = [...body.matchAll(/<Path>([^<]+)<\/Path>/gu)].map((m) => m[1] ?? "");
  return { folders, reference: /<CallerReference>([^<]+)</u.exec(body)?.[1] ?? "" };
}
/** The purges of one edge: how far each is, and the answer to the caller. */
export function purger(forget: (folders: readonly string[]) => void): {
  hold: () => () => void;
  take: (purge: Purge) => string;
} {
  const known = new Map<string, string>();
  const open: string[] = [];
  let held = false;
  return {
    hold: () => {
      held = true;
      return () => {
        held = false;
        forget(open.splice(0));
      };
    },
    take: ({ folders, reference }) => {
      const paths = folders.join(" ");
      if (reference !== "" && (known.get(reference) ?? paths) !== paths) return "";
      known.set(reference, paths);
      if (held) open.push(...folders);
      else forget(folders);
      return `<Invalidation><Status>${held ? "InProgress" : "Completed"}</Status></Invalidation>`;
    },
  };
}
interface Service {
  env: Settings;
  service: string;
}
/** Signature Version 4 with the worker's key; a service that has one address for all calls signs its target too. */
export function signedByAws(
  req: IncomingMessage,
  body: string,
  { env, service }: Service,
): boolean {
  const time = String(req.headers["x-amz-date"]);
  const scope = `${time.slice(0, 8)}/us-east-1/${service}/aws4_request`;
  const hash = (text: string) => createHash("sha256").update(text).digest("hex");
  const mac = (key: string | Buffer, text: string) =>
    createHmac("sha256", key).update(text).digest();
  const target = service === "cloudfront" ? "" : ";x-amz-target";
  const names = `content-type;host;x-amz-date${target}`;
  const signed = names.split(";").map((name) => `${name}:${String(req.headers[name])}\n`);
  const canonical = `POST\n${req.url ?? ""}\n\n${signed.join("")}\n${names}\n${hash(body)}`;
  let key: string | Buffer = `AWS4${env.EDGE_PURGE_SECRET ?? ""}`;
  for (const step of scope.split("/")) key = mac(key, step);
  const want = mac(key, `AWS4-HMAC-SHA256\n${time}\n${scope}\n${hash(canonical)}`).toString("hex");
  return String(req.headers.authorization).endsWith(
    `Credential=${env.EDGE_PURGE_KEY_ID ?? ""}/${scope}, SignedHeaders=${names}, Signature=${want}`,
  );
}
