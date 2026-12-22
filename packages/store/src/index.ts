// VD-201. The one object store, spoken to as S3, for the API and the worker. Masters live under m/, packages under p/.
// Only calls that every S3-type store has: path-style addresses, no ACL, no bulk delete, a SHA-256 kept for each part.
import { createHash } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import { stat } from "node:fs/promises";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import * as s3 from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import * as calls from "./client.ts";
import { type Found, type Grant, OLD, type Part, type Piece, StoreUnavailable } from "./client.ts";

export { each, StoreUnavailable, type Found, type Grant, type Part } from "./client.ts";

interface Limit {
  abortSignal: AbortSignal;
}
export const GRANT_SECONDS = 15 * 60;
const SUM = "x-amz-checksum-sha256";
/** A name never gets other bytes: a changed file has a new name, so whoever holds one never asks for it again. */
const FOREVER = "public, max-age=31536000, immutable";

/** The second store does not hold what was judged. */
export class CopyDiffers extends Error {
  override name = "CopyDiffers";
}
// The headers stay headers and are signed, so the address works for these exact bytes alone.
const exactly = (headers: Grant["headers"]) => ({
  expiresIn: GRANT_SECONDS,
  unhoistableHeaders: new Set([SUM]),
  signableHeaders: new Set(["host", ...Object.keys(headers)]),
});

export class Store {
  readonly #bucket: calls.Bucket;
  readonly #client: s3.S3Client;
  constructor(bucket: calls.Bucket) {
    this.#bucket = bucket;
    this.#client = bucket.client;
  }
  #at(key: string): { Bucket: string; Key: string } {
    return this.#bucket.at(key);
  }
  /** The store must begin its answer in time; the file behind it may take as long as it is large, or until `stop` says so. */
  async #body(key: string): Promise<{ from: Readable; how: s3.GetObjectCommandOutput }> {
    const wait = new AbortController();
    const late = setTimeout(() => {
      wait.abort();
    }, calls.CALL_MS);
    try {
      const ask = new s3.GetObjectCommand(this.#at(key));
      const how = await this.#client.send(ask, { abortSignal: wait.signal });
      if (!(how.Body instanceof Readable)) throw new Error("No body");
      return { from: how.Body, how };
    } finally {
      clearTimeout(late);
    }
  }

  async get(key: string, file: string, stop?: AbortSignal): Promise<void> {
    await this.#bucket.call("store.get", async () => {
      stop?.throwIfAborted();
      await pipeline((await this.#body(key)).from, createWriteStream(file), { signal: stop });
    });
  }
  /** A small text, or null when the store holds none of this name. */
  async text(key: string): Promise<string | null> {
    const read = async () => (await this.#body(key)).how.Body?.transformToString() ?? "";
    return this.#bucket.call("store.text", read, ["NoSuchKey"]);
  }
  async put(key: string, file: string, type: string): Promise<void> {
    const { size } = await stat(file);
    await this.#bucket.call("store.put", async () => {
      // The SDK leaves the file of a failed put open.
      const from = createReadStream(file);
      const how = { ContentLength: size, ContentType: type, CacheControl: FOREVER };
      const body = { Body: from, ...how };
      try {
        await this.#client.send(
          new s3.PutObjectCommand({ ...this.#at(key), ...body }),
          calls.sending(size),
        );
      } finally {
        from.destroy();
      }
    });
  }
  /** One more copy of a file under another name. The store moves the bytes; the type and the cache rule stay. */
  async copy(from: string, to: string): Promise<void> {
    const ask = new s3.CopyObjectCommand({
      ...this.#at(to),
      CopySource: `${this.#bucket.name}/${from}`,
    });
    await this.#bucket.call("store.copy", (limit) => this.#client.send(ask, limit));
  }
  /** A small file of letters for a package. Like all files there it gets its cache rule from the edge. */
  async putText(key: string, body: string, type: string): Promise<void> {
    const ask = new s3.PutObjectCommand({ ...this.#at(key), ContentType: type, Body: body });
    await this.#bucket.call("store.put", (limit) => this.#client.send(ask, limit));
  }
  /** A small list that every cache asks for again after `seconds`. */
  async putJson(key: string, text: string, seconds: number): Promise<void> {
    const how = { ContentType: "application/json", CacheControl: `max-age=${seconds}` };
    const ask = new s3.PutObjectCommand({ ...this.#at(key), ...how, Body: text });
    await this.#bucket.call("store.put", (limit) => this.#client.send(ask, limit));
  }
  async head(key: string): Promise<Found | null> {
    const ask = new s3.HeadObjectCommand({ ...this.#at(key), ChecksumMode: "ENABLED" });
    const found = await this.#bucket.call("store.head", (limit) => this.#client.send(ask, limit), [
      "NotFound",
    ]);
    return found && { bytes: found.ContentLength ?? 0, checksum: found.ChecksumSHA256 };
  }
  async list(prefix: string): Promise<calls.Stored[]> {
    const found: calls.Stored[] = [];
    let after: string | undefined;
    do {
      const place = { Bucket: this.#bucket.name, Prefix: prefix, ContinuationToken: after };
      const ask = new s3.ListObjectsV2Command(place);
      const page = await this.#bucket.call("store.list", (limit) => this.#client.send(ask, limit));
      found.push(...(page?.Contents ?? []).map(calls.asStored));
      after = page?.IsTruncated === true ? page.NextContinuationToken : undefined;
    } while (after !== undefined);
    return found;
  }
  /** One folder of one drama, or one file in it; never a neighbour whose name begins the same, never the whole bucket. */
  async #within(prefix: string): Promise<{ base: string; keys: string[] }> {
    const base = prefix.replace(/\/$/u, "");
    if (!/^[mpc]\/[^/]+\/[^/]+/u.test(base)) throw new Error("this takes one folder of one drama");
    const keys = (await this.list(base)).map(({ key }) => key);
    return { base, keys: keys.filter((key) => key === base || key.startsWith(base + "/")) };
  }
  async remove(prefix: string): Promise<void> {
    const { keys } = await this.#within(prefix);
    await calls.each(keys, (key) => this.#delete(key));
  }
  async #delete(key: string): Promise<void> {
    const ask = new s3.DeleteObjectCommand(this.#at(key));
    await this.#bucket.call("store.delete", (limit) => this.#client.send(ask, limit));
  }

  /** Reads a whole folder back: SHA-256 over the sorted lines `name:sha256`, joined by line ends. */
  async digest(prefix: string): Promise<string> {
    const { base, keys } = await this.#within(prefix);
    const lines: string[] = [];
    await calls.each(keys, async (key) => {
      const sum = createHash("sha256");
      await this.#bucket.call("store.digest", async () =>
        pipeline((await this.#body(key)).from, sum),
      );
      lines.push(`${key.slice(base.length + 1)}:${sum.digest("hex")}`);
    });
    return createHash("sha256").update(lines.sort().join("\n")).digest("hex");
  }
  /**
   * Copies a judged package to a second store and reads it back there. What differs from the digest does not stay, and a
   * copy that was proven before is left alone, whatever has happened to the first one.
   */
  async copyTo(second: Store, prefix: string, digest: string): Promise<void> {
    if ((await second.digest(prefix)) === digest) return;
    const { keys } = await this.#within(prefix);
    await calls.each(keys, async (key) => {
      await this.#bucket.call("store.copy", async () => {
        const { from, how } = await this.#body(key);
        // A body that nobody reads to its end keeps its socket, and the first store has only so many.
        try {
          await second.#take(key, from, how);
        } finally {
          from.destroy();
        }
      });
    });
    if ((await second.digest(prefix)) === digest) return;
    await second.remove(prefix);
    throw new CopyDiffers("the second copy is not the judged package");
  }
  async #take(key: string, from: Readable, how: s3.GetObjectCommandOutput): Promise<void> {
    const { ContentLength, ContentType, CacheControl } = how;
    const kept = { ContentLength, ContentType, CacheControl };
    const ask = new s3.PutObjectCommand({ ...this.#at(key), ...kept, Body: from });
    await this.#bucket.call("store.take", () =>
      this.#client.send(ask, calls.sending(ContentLength ?? 0)),
    );
  }

  /** Opens an upload in parts. The store keeps a SHA-256 of each part only when it is asked to here. */
  async open(key: string, type: string): Promise<string> {
    const how = { ContentType: type, ChecksumAlgorithm: "SHA256" } as const;
    const ask = new s3.CreateMultipartUploadCommand({ ...this.#at(key), ...how });
    const reply = await this.#bucket.call("store.open", (limit) => this.#client.send(ask, limit));
    if (reply?.UploadId === undefined) throw new StoreUnavailable("store.open: no upload");
    return reply.UploadId;
  }
  async signPart(piece: Piece & { uploadId: string; number: number }): Promise<Grant> {
    const { key, uploadId, number, bytes, checksum } = piece;
    const part = { UploadId: uploadId, PartNumber: number };
    const body = { ContentLength: bytes, ChecksumSHA256: checksum };
    const ask = new s3.UploadPartCommand({ ...this.#at(key), ...part, ...body });
    const headers = { "content-length": String(bytes), [SUM]: checksum };
    return { url: await getSignedUrl(this.#client, ask, exactly(headers)), headers };
  }
  /** One address for one small file of exactly this length, type and content. */
  async signPut({ key, bytes, checksum, type }: Piece & { type: string }): Promise<Grant> {
    const body = { ContentLength: bytes, ContentType: type, ChecksumSHA256: checksum };
    const ask = new s3.PutObjectCommand({ ...this.#at(key), ...body });
    const headers = { "content-length": String(bytes), "content-type": type, [SUM]: checksum };
    return { url: await getSignedUrl(this.#client, ask, exactly(headers)), headers };
  }
  /** The parts that arrived, or null when the store no longer holds this upload open. */
  async parts(key: string, uploadId: string): Promise<Part[] | null> {
    const ask = (limit: Limit) => this.#parts({ ...this.#at(key), UploadId: uploadId }, limit);
    return this.#bucket.call("store.parts", ask, ["NoSuchUpload"]);
  }
  async #parts(upload: s3.ListPartsCommandInput, limit: Limit): Promise<Part[]> {
    const found: Part[] = [];
    let after: string | undefined;
    // The SDK's own paginator follows the marker that a real store also puts on the last page, and never ends.
    do {
      const ask = new s3.ListPartsCommand({ ...upload, PartNumberMarker: after });
      const page = await this.#client.send(ask, limit);
      for (const part of page.Parts ?? []) {
        const { PartNumber = 0, Size = 0, LastModified = OLD } = part;
        const sum = { checksum: part.ChecksumSHA256, etag: part.ETag };
        found.push({ number: PartNumber, bytes: Size, at: LastModified, ...sum });
      }
      after = page.IsTruncated === true ? page.NextPartNumberMarker : undefined;
    } while (after !== undefined);
    return found;
  }
  /** The finish must name every part's checksum again, or the store refuses it. False when the upload is no longer open. */
  async complete(key: string, uploadId: string, parts: readonly Part[]): Promise<boolean> {
    const Parts = parts.map(({ number, etag, checksum }) => ({
      PartNumber: number,
      ETag: etag,
      ChecksumSHA256: checksum,
    }));
    const upload = { UploadId: uploadId, MultipartUpload: { Parts } };
    const ask = new s3.CompleteMultipartUploadCommand({ ...this.#at(key), ...upload });
    const send = (limit: Limit) => this.#client.send(ask, limit);
    return (await this.#bucket.call("store.complete", send, ["NoSuchUpload"])) !== null;
  }
  async abort(key: string, uploadId: string): Promise<void> {
    const ask = new s3.AbortMultipartUploadCommand({ ...this.#at(key), UploadId: uploadId });
    await this.#bucket.call("store.abort", (limit) => this.#client.send(ask, limit), [
      "NoSuchUpload",
    ]);
  }
  /** The uploads that were never finished, below this prefix. */
  async openUploads(prefix: string): Promise<calls.Open[]> {
    const found: calls.Open[] = [];
    let from: Pick<s3.ListMultipartUploadsCommandInput, "KeyMarker" | "UploadIdMarker"> | undefined;
    do {
      const place = { Bucket: this.#bucket.name, Prefix: prefix, ...from };
      const ask = new s3.ListMultipartUploadsCommand(place);
      const page = await this.#bucket.call("store.uploads", (limit) =>
        this.#client.send(ask, limit),
      );
      found.push(...(page?.Uploads ?? []).map(calls.asOpen));
      const next = { KeyMarker: page?.NextKeyMarker, UploadIdMarker: page?.NextUploadIdMarker };
      from = page?.IsTruncated === true ? next : undefined;
    } while (from !== undefined);
    return found;
  }
  /** Removes all that one key ever started here, also an upload whose id was never written down. */
  async abandon(key: string): Promise<void> {
    const open = await this.openUploads(key);
    const own = open.filter((upload) => upload.key === key);
    await Promise.all(own.map(({ uploadId }) => this.abort(key, uploadId)));
    await this.#delete(key);
  }
  abandonAll(keys: readonly string[]): Promise<void> {
    return calls.each(keys, (key) => this.abandon(key));
  }
}

/** Null when a setting is missing: the program still starts, without uploads. */
export function openStore(cfg: calls.Settings): Store | null {
  const bucket = calls.openBucket(cfg);
  return bucket && new Store(bucket);
}
