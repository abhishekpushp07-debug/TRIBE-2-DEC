// TEST-DOUBLE(provider=cloudfront, paid=yes): the supplier's own block list, its key value store, for edge-double.ts: behind its
// API as documented (signed calls, 50 names each, 5 MB, all or nothing, only for whoever knows the last state), and as our check sees it.
import { createHash, createPublicKey, verify } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import { join } from "node:path";
import { z } from "zod";
import { signingKey } from "../../apps/worker/dist/src/edge/sign.js";
import { readOrNull } from "./edge-answer.ts";
import type { BlockList } from "./edge-rules.ts";
import { bodyOf, type Settings } from "./purge-double.ts";

const NAMES_A_CALL = 50;
const LIMIT = 5_000_000;
const FILE_MS = 5_000;
const CHANGE = z.object({
  Puts: z.array(z.object({ Key: z.string().max(512), Value: z.string().max(1024) })).default([]),
  Deletes: z.array(z.object({ Key: z.string() })).default([]),
});
/** The file that the worker writes for a supplier without a list of its own: { "<kind>:<name>": <Unix second of its end> }. */
const FILE = z.record(z.string(), z.number());
/** The supplier's own list, as a test may look at it. */
export interface HeldLines {
  names: ReadonlySet<string>;
  /** The most bytes it ever held. */
  most: () => number;
  /** The supplier does the work of the next change, but its answer is lost. */
  lose: () => void;
}

const hash = (text: string) => createHash("sha256").update(text).digest("hex");
/** Signature Version 4A over the method, the path in double code, four headers and the body. */
function signedCall(req: IncomingMessage, body: string, env: Settings): boolean {
  const time = String(req.headers["x-amz-date"]);
  const scope = `${time.slice(0, 8)}/cloudfront-keyvaluestore/aws4_request`;
  const names = "content-type;host;x-amz-date;x-amz-region-set";
  const heads = names.split(";").map((name) => `${name}:${String(req.headers[name])}`);
  const path = (req.url ?? "").split("/").map(encodeURIComponent).join("/");
  const asked = [req.method, path, "", ...heads, "", names, hash(body)].join("\n");
  const text = ["AWS4-ECDSA-P256-SHA256", time, scope, hash(asked)].join("\n");
  const id = env.EDGE_PURGE_KEY_ID ?? "";
  const [said = "", signature = ""] = (req.headers.authorization ?? "").split(", Signature=");
  const key = createPublicKey(signingKey(id, env.EDGE_PURGE_SECRET ?? ""));
  return (
    said === `AWS4-ECDSA-P256-SHA256 Credential=${id}/${scope}, SignedHeaders=${names}` &&
    verify("sha256", Buffer.from(text), key, Buffer.from(signature, "hex"))
  );
}

class Lines implements HeldLines {
  readonly names = new Set<string>();
  /** Goes up with every change: the supplier's ETag. */
  state = 1;
  lost = false;
  #bytes = 0;
  #most = 0;
  most = (): number => this.#most;
  lose = (): void => {
    this.lost = true;
  };
  /** All of it or nothing; the status is the supplier's. */
  change({ Puts, Deletes }: z.output<typeof CHANGE>): number {
    if (Puts.length + Deletes.length > NAMES_A_CALL) return 400;
    if (!Deletes.every(({ Key }) => this.names.has(Key))) return 404;
    // A name, its value and one more byte for each, as in the supplier's own examples.
    const fresh = Puts.filter(({ Key }) => !this.names.has(Key));
    const more = fresh.map(({ Key, Value }) => Key.length + Value.length + 1);
    const less = Deletes.map(({ Key }) => Key.length + 2);
    let bytes = this.#bytes;
    for (const n of more) bytes += n;
    for (const n of less) bytes -= n;
    if (bytes > LIMIT) return 402;
    for (const { Key } of fresh) this.names.add(Key);
    for (const { Key } of Deletes) this.names.delete(Key);
    this.#bytes = bytes;
    this.#most = Math.max(this.#most, bytes);
    this.state++;
    return 200;
  }
}

export interface ListDouble extends BlockList {
  held: HeldLines;
  /** One call of the supplier's API. */
  serve: (req: IncomingMessage, res: ServerResponse) => Promise<void>;
  /** From now on our check cannot read the list; what comes back mends it. */
  unread: () => () => void;
}
export function listDouble(env: Settings, folder: string): ListDouble {
  const held = new Lines();
  const path = `/key-value-stores/${encodeURIComponent(env.EDGE_LIST_TARGET ?? "")}`;
  const answer = (req: IncomingMessage, body: string): number => {
    if (!signedCall(req, body, env)) return 403;
    if (req.url !== (req.method === "GET" ? path : `${path}/keys`)) return 404;
    if (req.method === "GET") return 200;
    if (req.headers["if-match"] !== `KV${held.state}`) return 409;
    return held.change(CHANGE.parse(JSON.parse(body)));
  };
  let lines: z.output<typeof FILE> = {};
  let read = -Infinity;
  let broken = false;
  return {
    held,
    serve: async (req, res) => {
      const status = answer(req, await bodyOf(req));
      if (held.lost && req.method === "POST") res.destroy();
      else res.writeHead(status, status === 200 ? { etag: `KV${held.state}` } : {}).end("{}");
      if (req.method === "POST") held.lost = false;
    },
    // The file counts too, and is read again every few seconds: the labs of other lanes know no list of the supplier.
    exists: async (name) => {
      if (broken) throw new Error("the block list is away");
      if (performance.now() - read > FILE_MS) {
        read = performance.now();
        const text = await readOrNull(join(folder, "edge/blocked.json"));
        lines = FILE.parse(JSON.parse(String(text ?? "{}")));
      }
      return held.names.has(name) || (lines[name] ?? 0) > Date.now() / 1000;
    },
    unread: () => {
      broken = true;
      return () => {
        broken = false;
      };
    },
  };
}
