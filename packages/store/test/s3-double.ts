// TEST-DOUBLE(provider=object-store, paid=yes): a strict S3 server in memory. Its refusals copy those of a real protocol
// server (versitygw) on 22 December 2026: every request signed, a SHA-256 kept per part, no finish without all of them.
import { createHash, randomUUID } from "node:crypto";
import { createServer, type IncomingHttpHeaders, type Server } from "node:http";
import { signed } from "./signature.ts";

interface Item {
  body: Buffer[];
  bytes: number;
  etag: string;
  type?: string | undefined;
  checksum?: string | undefined;
}
interface Upload {
  key: string;
  type?: string | undefined;
  keeps: "sha256" | "nothing";
  parts: Map<number, Item>;
}
interface Call {
  method: string;
  key: string;
  query: URLSearchParams;
  headers: IncomingHttpHeaders;
  body: Buffer;
}
interface Answer {
  status: number;
  headers?: Record<string, string>;
  body?: Buffer[];
}

const digest = (how: string, body: Buffer) => createHash(how).update(body);
const sumOf = (headers: IncomingHttpHeaders) => headers["x-amz-checksum-sha256"]?.toString();
const holds = (body: Buffer, sum?: string) =>
  sum === undefined || sum === digest("sha256", body).digest("base64");
const tag = (name: string, value: string | number) => `<${name}>${value}</${name}>`;
function xml(name: string, inner: string, status = 200): Answer {
  const text = `<?xml version="1.0" encoding="UTF-8"?>${tag(name, inner)}`;
  return { status, headers: { "content-type": "application/xml" }, body: [Buffer.from(text)] };
}
const refuse = (status: number, code: string) =>
  xml("Error", tag("Code", code) + tag("Message", code), status);

/** What one <Part> of a finish names. */
function claim(part: string) {
  const read = (name: string) => new RegExp(`<${name}>([^<]*)</`, "u").exec(part)?.[1];
  const etag = read("ETag")?.replaceAll("&quot;", '"');
  return { number: Number(read("PartNumber")), etag, checksum: read("ChecksumSHA256") };
}

class Shelf {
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
    const item = { body: [body], bytes: body.length, etag, checksum };
    const type = headers["content-type"];
    upload?.parts.set(Number(query.get("partNumber")), item);
    if (id === null) this.objects.set(key, { ...item, type });
    return { status: 200, headers: { etag } };
  }
  open({ key, headers }: Call): Answer {
    const id = randomUUID();
    const keeps = headers["x-amz-checksum-algorithm"] === "SHA256" ? "sha256" : "nothing";
    this.uploads.set(id, { key, type: headers["content-type"], keeps, parts: new Map() });
    return xml("InitiateMultipartUploadResult", tag("Key", key) + tag("UploadId", id));
  }
  parts({ key, query }: Call): Answer {
    const upload = this.uploads.get(query.get("uploadId") ?? "");
    if (upload?.key !== key) return refuse(404, "NoSuchUpload");
    const rows = [...upload.parts].sort(([a], [b]) => a - b);
    const list = rows.map(([number, { bytes, etag, checksum = "" }]) => {
      const sum = upload.keeps === "sha256" ? tag("ChecksumSHA256", checksum) : "";
      return tag("Part", tag("PartNumber", number) + tag("Size", bytes) + tag("ETag", etag) + sum);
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
    let bytes = 0;
    for (const part of parts) bytes += part.bytes;
    const whole = { body: parts.flatMap((part) => part.body), bytes, type: upload.type };
    this.objects.set(key, { ...whole, etag: `"${id}-${parts.length}"` });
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
    const list = rows.map(([id, { key }]) => tag("Upload", tag("Key", key) + tag("UploadId", id)));
    return xml("ListMultipartUploadsResult", tag("IsTruncated", "false") + list.join(""));
  }
  list({ query }: Call): Answer {
    const after = query.get("continuation-token") ?? "";
    const prefix = query.get("prefix") ?? "";
    const keys = [...this.objects.keys()].filter((key) => key.startsWith(prefix) && key > after);
    const page = keys.sort().slice(0, 1000);
    const more = keys.length > page.length;
    const rows = page.map((key) =>
      tag("Contents", tag("Key", key) + tag("Size", this.objects.get(key)?.bytes ?? 0)),
    );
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
  /** Calls on the bucket itself: make it, or list what it holds. */
  bucket(call: Call): Answer {
    if (call.method === "PUT") return { status: 200 };
    return call.query.has("uploads") ? this.openUploads(call) : this.list(call);
  }
  serve(call: Call): Answer {
    if (call.key === "") return this.bucket(call);
    const inUpload = call.query.has("uploadId");
    switch (call.method) {
      case "PUT":
        return this.put(call);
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
      const { status, headers, body } = signed(req)
        ? shelf.serve({ ...call, body: Buffer.concat(chunks) })
        : refuse(403, "SignatureDoesNotMatch");
      res.writeHead(status, headers);
      for (const chunk of body ?? []) res.write(chunk);
      res.end();
    });
  });
}
