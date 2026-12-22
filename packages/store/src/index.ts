// VD-201. The one object store, spoken to as S3, for the API and the worker. Masters live under m/, packages under p/.
// Only calls that every S3-type store has: path-style addresses, no ACL, no bulk delete, a SHA-256 kept for each part.
import { createReadStream, createWriteStream } from "node:fs";
import { stat } from "node:fs/promises";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import * as s3 from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { outbound, type Config } from "@tribe/policy";

type Setting = "STORE_ENDPOINT" | "STORE_REGION" | "STORE_BUCKET" | "STORE_KEY_ID" | "STORE_SECRET";
export interface Found {
  bytes: number;
  checksum?: string | undefined;
}
export interface Part extends Found {
  number: number;
  etag?: string | undefined;
}
/** A signed address and the headers its sender must repeat exactly. */
export interface Grant {
  url: string;
  headers: Record<string, string>;
}
interface Piece {
  key: string;
  bytes: number;
  checksum: string;
}

export const GRANT_SECONDS = 15 * 60;
/** Below the SDK's own 50 sockets. */
const CALLS_AT_ONCE = 40;
const SUM = "x-amz-checksum-sha256";

/** Carries only the supplier's error name: its message can hold a signed address. */
export class StoreUnavailable extends Error {
  override name = "StoreUnavailable";
}
const named = (error: unknown): string => (error instanceof Error ? error.name : "unknown");
// The headers stay headers and are signed, so the address works for these exact bytes alone.
const exactly = (headers: Grant["headers"]) => ({
  expiresIn: GRANT_SECONDS,
  unhoistableHeaders: new Set([SUM]),
  signableHeaders: new Set(["host", ...Object.keys(headers)]),
});

export class Store {
  readonly #client: s3.S3Client;
  readonly #bucket: string;
  readonly #waiting: (() => void)[] = [];
  #busy = 0;
  constructor(client: s3.S3Client, bucket: string) {
    this.#client = client;
    this.#bucket = bucket;
  }
  /** One supplier call, never inside a database transaction. `absent` names the errors that mean null. */
  async #call<T>(what: string, run: () => Promise<T>, absent: string[] = []): Promise<T | null> {
    return outbound(what, async () => {
      await this.#turn();
      try {
        return await run();
      } catch (error) {
        if (absent.includes(named(error))) return null;
        throw new StoreUnavailable(`${what}: ${named(error)}`);
      } finally {
        const next = this.#waiting.shift();
        if (next) next();
        else this.#busy--;
      }
    });
  }
  // The SDK counts the wait for a free socket as connecting, so a call must not be made before one is free.
  async #turn(): Promise<void> {
    if (this.#busy < CALLS_AT_ONCE) this.#busy++;
    else await new Promise<void>((go) => this.#waiting.push(go));
  }
  #at(key: string): { Bucket: string; Key: string } {
    return { Bucket: this.#bucket, Key: key };
  }

  async get(key: string, file: string): Promise<void> {
    await this.#call("store.get", async () => {
      const { Body } = await this.#client.send(new s3.GetObjectCommand(this.#at(key)));
      if (!(Body instanceof Readable)) throw new Error("No body");
      await pipeline(Body, createWriteStream(file));
    });
  }
  async put(key: string, file: string, type: string): Promise<void> {
    const { size } = await stat(file);
    await this.#call("store.put", () => {
      const body = { Body: createReadStream(file), ContentLength: size, ContentType: type };
      return this.#client.send(new s3.PutObjectCommand({ ...this.#at(key), ...body }));
    });
  }
  async head(key: string): Promise<Found | null> {
    const ask = new s3.HeadObjectCommand({ ...this.#at(key), ChecksumMode: "ENABLED" });
    const found = await this.#call("store.head", () => this.#client.send(ask), ["NotFound"]);
    return found && { bytes: found.ContentLength ?? 0, checksum: found.ChecksumSHA256 };
  }
  async list(prefix: string): Promise<{ key: string; bytes: number }[]> {
    const found: { key: string; bytes: number }[] = [];
    await this.#call("store.list", async () => {
      const ask = { Bucket: this.#bucket, Prefix: prefix };
      for await (const page of s3.paginateListObjectsV2({ client: this.#client }, ask)) {
        for (const { Key = "", Size = 0 } of page.Contents ?? []) {
          found.push({ key: Key, bytes: Size });
        }
      }
    });
    return found;
  }
  /** Deletes one folder of one drama. A shorter prefix is a mistake that would empty the bucket. */
  async remove(prefix: string): Promise<void> {
    if (!/^[mp]\/[^/]+\/[^/]+/u.test(prefix)) throw new Error("remove() takes one folder");
    const found = await this.list(prefix);
    await Promise.all(found.map(({ key }) => this.#delete(key)));
  }
  async #delete(key: string): Promise<void> {
    const ask = new s3.DeleteObjectCommand(this.#at(key));
    await this.#call("store.delete", () => this.#client.send(ask));
  }

  /** Opens an upload in parts. The store keeps a SHA-256 of each part only when it is asked to here. */
  async open(key: string, type: string): Promise<string> {
    const how = { ContentType: type, ChecksumAlgorithm: "SHA256" } as const;
    const ask = new s3.CreateMultipartUploadCommand({ ...this.#at(key), ...how });
    const reply = await this.#call("store.open", () => this.#client.send(ask));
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
    return this.#call("store.parts", () => this.#parts(key, uploadId), ["NoSuchUpload"]);
  }
  async #parts(key: string, uploadId: string): Promise<Part[]> {
    const found: Part[] = [];
    const upload = { ...this.#at(key), UploadId: uploadId };
    let after: string | undefined;
    // The SDK's own paginator follows the marker that a real store also puts on the last page, and never ends.
    do {
      const ask = new s3.ListPartsCommand({ ...upload, PartNumberMarker: after });
      const page = await this.#client.send(ask);
      for (const { PartNumber = 0, Size = 0, ChecksumSHA256, ETag } of page.Parts ?? []) {
        found.push({ number: PartNumber, bytes: Size, checksum: ChecksumSHA256, etag: ETag });
      }
      after = page.IsTruncated === true ? page.NextPartNumberMarker : undefined;
    } while (after !== undefined);
    return found;
  }
  /** The finish must name every part's checksum again, or the store refuses it. */
  async complete(key: string, uploadId: string, parts: readonly Part[]): Promise<void> {
    const Parts = parts.map(({ number, etag, checksum }) => ({
      PartNumber: number,
      ETag: etag,
      ChecksumSHA256: checksum,
    }));
    const upload = { UploadId: uploadId, MultipartUpload: { Parts } };
    const ask = new s3.CompleteMultipartUploadCommand({ ...this.#at(key), ...upload });
    await this.#call("store.complete", () => this.#client.send(ask));
  }
  async abort(key: string, uploadId: string): Promise<void> {
    const ask = new s3.AbortMultipartUploadCommand({ ...this.#at(key), UploadId: uploadId });
    await this.#call("store.abort", () => this.#client.send(ask), ["NoSuchUpload"]);
  }
  /** Removes all that one key ever started here, also an upload whose id was never written down. */
  async abandon(key: string): Promise<void> {
    const ask = new s3.ListMultipartUploadsCommand({ Bucket: this.#bucket, Prefix: key });
    const open = await this.#call("store.uploads", () => this.#client.send(ask));
    const ids = (open?.Uploads ?? []).filter((upload) => upload.Key === key);
    await Promise.all(ids.map(({ UploadId = "" }) => this.abort(key, UploadId)));
    await this.#delete(key);
  }
}

/** Null when a setting is missing: the program still starts, without uploads. */
export function openStore(cfg: Pick<Config, Setting>): Store | null {
  const { STORE_ENDPOINT, STORE_REGION, STORE_BUCKET, STORE_KEY_ID, STORE_SECRET } = cfg;
  const all = [STORE_ENDPOINT, STORE_REGION, STORE_BUCKET, STORE_KEY_ID, STORE_SECRET];
  if (all.includes("")) return null;
  const client = new s3.S3Client({
    endpoint: STORE_ENDPOINT,
    region: STORE_REGION,
    credentials: { accessKeyId: STORE_KEY_ID, secretAccessKey: STORE_SECRET },
    forcePathStyle: true,
    // The SDK's own default adds a CRC32 that many S3-type stores refuse.
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
    requestHandler: { connectionTimeout: 3000, socketTimeout: 20_000 },
  });
  return new Store(client, STORE_BUCKET);
}
