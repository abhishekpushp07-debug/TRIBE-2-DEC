// TEST-DOUBLE(provider=cloudfront+bunny, paid=yes): how both suppliers take a purge, for edge-double.ts: the login, the folders, and
// the answer that says whether it is finished.
import { createHash, createHmac } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";

export type Settings = Record<string, string | undefined>;
interface Purge {
  folders: string[];
  /** CloudFront: the same reference with the same folders is the same purge, asked about again. */
  reference: string;
}
export async function bodyOf(req: IncomingMessage): Promise<string> {
  let body = "";
  for await (const part of req) body += String(part);
  return body;
}
/** What a purge names, or null when its login is wrong. */
async function purged(req: IncomingMessage, env: Settings): Promise<Purge | null> {
  const body = await bodyOf(req);
  return env.EDGE_SUPPLIER === "bunny" ? atBunny(req, env) : atCloudFront(req, body, env);
}
function atBunny(req: IncomingMessage, env: Settings): Purge | null {
  if (req.headers.accesskey !== env.EDGE_PURGE_SECRET) return null;
  const { searchParams } = new URL(req.url ?? "", env.EDGE_BASE_URL);
  return { folders: [new URL(searchParams.get("url") ?? "").pathname], reference: "" };
}
function atCloudFront(req: IncomingMessage, body: string, env: Settings): Purge | null {
  const target = `/2020-05-31/distribution/${env.EDGE_PURGE_TARGET ?? ""}/invalidation`;
  const login = { id: env.EDGE_PURGE_KEY_ID, secret: env.EDGE_PURGE_SECRET };
  if (req.url !== target || !signedByAws(req, body, login)) return null;
  const folders = [...body.matchAll(/<Path>([^<]+)<\/Path>/gu)].map((m) => m[1] ?? "");
  return { folders, reference: /<CallerReference>([^<]+)</u.exec(body)?.[1] ?? "" };
}
/** The purges of one edge: how far each is, and the answer to the caller. */
export function purger(
  env: Settings,
  stats: { purges: number },
  forget: (folders: readonly string[]) => void,
): { hold: () => () => void; serve: (req: IncomingMessage, res: ServerResponse) => Promise<void> } {
  const known = new Map<string, string>();
  const open: string[] = [];
  let held = false;
  const take = ({ folders, reference }: Purge): number => {
    const paths = folders.join(" ");
    if (reference !== "" && (known.get(reference) ?? paths) !== paths) return 400;
    known.set(reference, paths);
    if (held) open.push(...folders);
    else forget(folders);
    return 201;
  };
  return {
    hold: () => {
      held = true;
      return () => {
        held = false;
        forget(open.splice(0));
      };
    },
    serve: async (req, res) => {
      const purge = await purged(req, env);
      if (purge) stats.purges++;
      const state = held ? "InProgress" : "Completed";
      res.writeHead(purge ? take(purge) : 403);
      res.end(`<Invalidation><Status>${state}</Status></Invalidation>`);
    },
  };
}
interface Login {
  id: string | undefined;
  secret: string | undefined;
}
/** Signature Version 4 over the method, the address, three headers and the body. */
export function signedByAws(req: IncomingMessage, body: string, login: Login): boolean {
  const time = String(req.headers["x-amz-date"]);
  const scope = `${time.slice(0, 8)}/us-east-1/cloudfront/aws4_request`;
  const hash = (text: string) => createHash("sha256").update(text).digest("hex");
  const mac = (key: string | Buffer, text: string) =>
    createHmac("sha256", key).update(text).digest();
  const [path = "", query = ""] = (req.url ?? "").split("?");
  const canonical = `${req.method ?? ""}\n${path}\n${query}\ncontent-type:${String(req.headers["content-type"])}\nhost:${String(req.headers.host)}\nx-amz-date:${time}\n\ncontent-type;host;x-amz-date\n${hash(body)}`;
  let key: string | Buffer = `AWS4${login.secret ?? ""}`;
  for (const step of scope.split("/")) key = mac(key, step);
  const want = mac(key, `AWS4-HMAC-SHA256\n${time}\n${scope}\n${hash(canonical)}`).toString("hex");
  return String(req.headers.authorization).endsWith(
    `Credential=${login.id ?? ""}/${scope}, SignedHeaders=content-type;host;x-amz-date, Signature=${want}`,
  );
}
