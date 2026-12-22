// TEST-DOUBLE(provider=object-store, paid=yes): a strict S3 server in memory. Its refusals copy those of a real protocol
// server (versitygw) on 22 December 2026: every request signed, a SHA-256 kept per part, no finish without all of them.
import { createHash, randomUUID } from "node:crypto";
import { createServer, type IncomingHttpHeaders, type Server } from "node:http";
import { type Answer, type Call, refuse, tag, xml } from "./answer.ts";
import { Rules } from "./s3-rules.ts";
import { KEY_ID, signed } from "./signature.ts";

interface Item {
  body: Buffer[];
  bytes: number;
  etag: string;
  at: string;
  type?: string | undefined;
  cache?: string | undefined;
  checksum?: string | undefined;
}
interface Upload {
  key: string;
  at: string;
  type?: string | undefined;
  keeps: "sha256" | "nothing";
  parts: Map<number, Item>;
}
const now = () => new Date().toISOString();
const digest = (how: string, body: Buffer) => createHash(how).update(body);
const sumOf = (headers: IncomingHttpHeaders) => headers["x-amz-checksum-sha256"]?.toString();
const holds = (body: Buffer, sum?: string) =>
  sum === undefined || sum === digest("sha256", body).digest("base64");
/** What one <Part> of a finish names. */
function claim(part: string) {
  const read = (name: string) => new RegExp(`<${name}>([^<]*)</`, "u").exec(part)?.[1];
  const etag = read("ETag")?.replaceAll("&quot;", '"');
  return { number: Number(read("PartNumber")), etag, checksum: read("ChecksumSHA256") };
}

/** The whole object. Its checksum is the one over the checksums of its parts, as S3 makes it. */
function joined({ type, keeps }: Upload, parts: Item[]): Omit<Item, "etag"> {
  const body = parts.flatMap((part) => part.body);
  const sums = Buffer.concat(parts.map((part) => Buffer.from(part.checksum ?? "", "base64")));
  const checksum = `${digest("sha256", sums).digest("base64")}-${parts.length}`;
  let bytes = 0;
  for (const part of parts) bytes += part.bytes;
  return { body, bytes, type, at: now(), checksum: keeps === "sha256" ? checksum : undefined };
}

class Shelf {
  readonly rules = new Rules();
  readonly objects = new Map<string, Item>();
  readonly uploads = new Map<string, Upload>();
  readonly finished = new Map<string, string>();

  put({ key, query, headers, body }: Call): Answer {
    const id = query.get("uploadId");
    const upload = this.uploads.get(id ?? "");
    if (id !== null && upload?.key !== key) return refuse(404, "NoSuchUpload");
    const checksum = sumOf(headers);
    if (!holds(body, checksum)) return refuse(400, "BadDigest");
    const etag = `"${digest("md5", body).digest("hex")}"`;
    const item = { body: [body], bytes: body.length, etag, checksum, at: now() };
    const [type, cache] = [headers["content-type"], headers["cache-control"]];
    upload?.parts.set(Number(query.get("partNumber")), item);
    if (id === null) this.objects.set(key, { ...item, type, cache });
    return { status: 200, headers: { etag } };
  }
  /** The store's own copy of one file: its bytes, type and cache rule stay. */
  copy({ key, headers }: Call): Answer {
    const from = decodeURIComponent(String(headers["x-amz-copy-source"]));
    const item = this.objects.get(from.split("/").slice(1).join("/"));
    if (!item) return refuse(404, "NoSuchKey");
    this.objects.set(key, { ...item, at: now() });
    return xml("CopyObjectResult", tag("ETag", item.etag) + tag("LastModified", now()));
  }
  open({ key, headers }: Call): Answer {
    const id = randomUUID();
    const keeps = headers["x-amz-checksum-algorithm"] === "SHA256" ? "sha256" : "nothing";
    const type = headers["content-type"];
    this.uploads.set(id, { key, type, keeps, at: now(), parts: new Map() });
    return xml("InitiateMultipartUploadResult", tag("Key", key) + tag("UploadId", id));
  }
  parts({ key, query }: Call): Answer {
    const upload = this.uploads.get(query.get("uploadId") ?? "");
    if (upload?.key !== key) return refuse(404, "NoSuchUpload");
    const rows = [...upload.parts].sort(([a], [b]) => a - b);
    const list = rows.map(([number, { bytes, etag, at, checksum = "" }]) => {
      const sum = upload.keeps === "sha256" ? tag("ChecksumSHA256", checksum) : "";
      const place = tag("PartNumber", number) + tag("LastModified", at);
      return tag("Part", place + tag("Size", bytes) + tag("ETag", etag) + sum);
    });
    // The real server names a next marker on every page, also the last: only IsTruncated ends the list.
    const next = tag("NextPartNumberMarker", rows.at(-1)?.[0] ?? 0);
    return xml("ListPartsResult", tag("IsTruncated", "false") + next + list.join(""));
  }
  finish({ key, query, body }: Call): Answer {
    const id = query.get("uploadId") ?? "";
    const upload = this.uploads.get(id);
    const done = xml("CompleteMultipartUploadResult", tag("Key", key));
    if (!upload && this.finished.get(id) === key) return done;
    if (upload?.key !== key) return refuse(404, "NoSuchUpload");
    const claims = body.toString().split("<Part>").slice(1).map(claim);
    const parts = this.matched(upload, claims);
    if (typeof parts === "string") return refuse(400, parts);
    this.objects.set(key, { ...joined(upload, parts), etag: `"${id}-${parts.length}"` });
    this.uploads.delete(id);
    this.finished.set(id, key);
    return done;
  }
  /** The parts a finish names, or the reason it is refused. */
  matched({ keeps, parts }: Upload, claims: ReturnType<typeof claim>[]): Item[] | string {
    const summed = keeps === "sha256";
    if (summed && claims.some((c) => c.checksum === undefined)) return "InvalidRequest";
    const same = claims.flatMap(({ number, etag, checksum }) => {
      const part = parts.get(number);
      if (part?.etag !== etag) return [];
      const other = summed && part?.checksum !== checksum;
      return part && !other ? [part] : [];
    });
    if (same.length < claims.length) return "InvalidPart";
    const short = same.slice(0, -1).some((part) => part.bytes < 5 * 1024 * 1024);
    return short ? "EntityTooSmall" : same;
  }
  openUploads({ query }: Call): Answer {
    const prefix = query.get("prefix") ?? "";
    const rows = [...this.uploads].filter(([, upload]) => upload.key.startsWith(prefix));
    const list = rows.map(([id, { key, at }]) =>
      tag("Upload", tag("Key", key) + tag("UploadId", id) + tag("Initiated", at)),
    );
    return xml("ListMultipartUploadsResult", tag("IsTruncated", "false") + list.join(""));
  }
  list({ query }: Call): Answer {
    const after = query.get("continuation-token") ?? "";
    const prefix = query.get("prefix") ?? "";
    const keys = [...this.objects.keys()].filter((key) => key.startsWith(prefix) && key > after);
    const page = keys.sort().slice(0, 1000);
    const more = keys.length > page.length;
    const rows = page.map((key) => {
      const { bytes = 0, at = "" } = this.objects.get(key) ?? {};
      return tag("Contents", tag("Key", key) + tag("Size", bytes) + tag("LastModified", at));
    });
    const next = more ? tag("NextContinuationToken", page.at(-1) ?? "") : "";
    return xml("ListBucketResult", tag("IsTruncated", String(more)) + next + rows.join(""));
  }
  read({ method, key, headers: asked }: Call): Answer {
    const item = this.objects.get(key);
    if (!item) return refuse(404, "NoSuchKey");
    const headers: Record<string, string> = {
      "content-length": String(item.bytes),
      "content-type": item.type ?? "",
      etag: item.etag,
    };
    if (item.cache !== undefined) headers["cache-control"] = item.cache;
    if (item.checksum !== undefined && asked["x-amz-checksum-mode"] === "ENABLED") {
      headers["x-amz-checksum-sha256"] = item.checksum;
    }
    return { status: 200, headers, body: method === "GET" ? item.body : [] };
  }
  drop({ key, query }: Call): Answer {
    const id = query.get("uploadId");
    if (id === null) this.objects.delete(key);
    else if (!this.uploads.delete(id)) return refuse(404, "NoSuchUpload");
    return { status: 204 };
  }
  /** Calls on the bucket itself: make it, give it a rule, or list what it holds. */
  bucket(call: Call): Answer {
    const rule = this.rules.serve(call);
    if (rule) return rule;
    if (call.method === "PUT") return { status: 200 };
    return call.query.has("uploads") ? this.openUploads(call) : this.list(call);
  }
  serve(call: Call, who: string | undefined): Answer {
    if (call.method === "OPTIONS") return this.rules.preflight(call);
    if (who === undefined) return refuse(403, "SignatureDoesNotMatch");
    if (who !== KEY_ID && !this.rules.admits(who, call)) return refuse(403, "AccessDenied");
    return this.obey(call);
  }
  obey(call: Call): Answer {
    if (call.key === "") return this.bucket(call);
    const inUpload = call.query.has("uploadId");
    switch (call.method) {
      case "PUT":
        return "x-amz-copy-source" in call.headers ? this.copy(call) : this.put(call);
      case "DELETE":
        return this.drop(call);
      case "POST":
        return inUpload ? this.finish(call) : this.open(call);
      default:
        return inUpload ? this.parts(call) : this.read(call);
    }
  }
}

/** A store that is not listening yet. The caller creates its bucket, as on a real server. */
export function strictStore(): Server {
  const shelf = new Shelf();
  return createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on("data", (chunk: Buffer) => chunks.push(chunk));
    req.on("end", () => {
      const url = new URL(req.url ?? "", "http://store.invalid");
      const key = decodeURIComponent(url.pathname).split("/").slice(2).join("/");
      const call = { method: req.method ?? "", key, query: url.searchParams, headers: req.headers };
      const whole = { ...call, body: Buffer.concat(chunks) };
      const { status, headers, body } = shelf.serve(whole, signed(req));
      res.writeHead(status, headers);
      for (const chunk of body ?? []) res.write(chunk);
      res.end();
    });
  });
}
