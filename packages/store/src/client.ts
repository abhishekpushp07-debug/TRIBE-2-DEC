// VD-201. The connection to one bucket, and every call through it: never inside a database transaction, at most 40 at once,
// ended after a few seconds when the store is silent, and never telling what the store said.
import { S3Client, type MultipartUpload, type _Object } from "@aws-sdk/client-s3";
import { outbound, type Config } from "@tribe/policy";

type Setting = "STORE_ENDPOINT" | "STORE_REGION" | "STORE_BUCKET" | "STORE_KEY_ID" | "STORE_SECRET";
export type Settings = Pick<Config, Setting>;

/** Below the SDK's own 50 sockets. */
const CALLS_AT_ONCE = 40;
/** With the wait before it, a call ends within 10 seconds. */
export const CALL_MS = 4000;
const WAIT_MS = 5500;
const BULK_AT_ONCE = 8;
/**
 * Work over many files takes a few places and leaves the others free: all at once it would wait in its own line until the
 * limit. After a failure nothing new begins, and the failure is passed on when all that had begun has ended.
 */
export async function each<T>(
  list: readonly T[],
  work: (item: T) => Promise<void>,
  atOnce = BULK_AT_ONCE,
): Promise<void> {
  const rest = list.values();
  let going = true;
  const hand = async () => {
    try {
      for (const item of rest) if (going) await work(item);
    } finally {
      going = false;
    }
  };
  const hands = Array.from({ length: atOnce }, hand);
  await Promise.allSettled(hands);
  await Promise.all(hands);
}
/** The limit of a call that sends a file: 500 kB a second is the slowest that still counts as moving. */
export const sending = (bytes: number): { abortSignal: AbortSignal } => ({
  abortSignal: AbortSignal.timeout(CALL_MS + Math.ceil(bytes / 500)),
});

/** Carries only the supplier's error name: its message can hold a signed address. */
export class StoreUnavailable extends Error {
  override name = "StoreUnavailable";
}
const named = (error: unknown): string => (error instanceof Error ? error.name : "unknown");

export class Bucket {
  readonly client: S3Client;
  readonly name: string;
  readonly #waiting = new Set<() => void>();
  #busy = 0;
  constructor(client: S3Client, name: string) {
    this.client = client;
    this.name = name;
  }
  at(key: string): { Bucket: string; Key: string } {
    return { Bucket: this.name, Key: key };
  }
  /** One call. `run` gets the time limit and hands it on, unless it moves a file. `absent` names the errors that mean null. */
  async call<T>(
    what: string,
    run: (limit: { abortSignal: AbortSignal }) => Promise<T>,
    absent: string[] = [],
  ): Promise<T | null> {
    return outbound(what, async () => {
      await this.#turn(what);
      try {
        return await run({ abortSignal: AbortSignal.timeout(CALL_MS) });
      } catch (error) {
        if (absent.includes(named(error))) return null;
        throw new StoreUnavailable(`${what}: ${named(error)}`);
      } finally {
        const [next] = this.#waiting;
        if (next) next();
        else this.#busy--;
      }
    });
  }
  // The SDK counts the wait for a free socket as connecting, so a call must not be made before one is free.
  async #turn(what: string): Promise<void> {
    if (this.#busy < CALLS_AT_ONCE) {
      this.#busy++;
      return;
    }
    await new Promise<void>((go, stop) => {
      const leave = setTimeout(() => {
        this.#waiting.delete(enter);
        stop(new StoreUnavailable(`${what}: no free place`));
      }, WAIT_MS);
      const enter = () => {
        clearTimeout(leave);
        this.#waiting.delete(enter);
        go();
      };
      this.#waiting.add(enter);
    });
  }
}

/** Null when a setting is missing: the program still starts, without uploads. */
export function openBucket(cfg: Settings): Bucket | null {
  const { STORE_ENDPOINT, STORE_REGION, STORE_BUCKET, STORE_KEY_ID, STORE_SECRET } = cfg;
  const all = [STORE_ENDPOINT, STORE_REGION, STORE_BUCKET, STORE_KEY_ID, STORE_SECRET];
  if (all.includes("")) return null;
  const client = new S3Client({
    endpoint: STORE_ENDPOINT,
    region: STORE_REGION,
    credentials: { accessKeyId: STORE_KEY_ID, secretAccessKey: STORE_SECRET },
    forcePathStyle: true,
    // The SDK's own default adds a CRC32 that many S3-type stores refuse.
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
    requestHandler: { connectionTimeout: 3000, socketTimeout: 20_000 },
  });
  return new Bucket(client, STORE_BUCKET);
}

// What the store tells about its files, parts and open uploads, in our own words.
export interface Found {
  bytes: number;
  checksum?: string | undefined;
}
export interface Part extends Found {
  number: number;
  /** When it arrived, by the store's clock. */
  at: Date;
  etag?: string | undefined;
}
export interface Stored {
  key: string;
  bytes: number;
  at: Date;
}
export interface Open {
  key: string;
  uploadId: string;
  at: Date;
}
/** A signed address and the headers its sender must repeat exactly. */
export interface Grant {
  url: string;
  headers: Record<string, string>;
}
export interface Piece {
  key: string;
  bytes: number;
  checksum: string;
}

export const OLD = new Date(0);
export const asStored = ({ Key = "", Size = 0, LastModified = OLD }: _Object): Stored => ({
  key: Key,
  bytes: Size,
  at: LastModified,
});
export const asOpen = ({ Key = "", UploadId = "", Initiated = OLD }: MultipartUpload): Open => ({
  key: Key,
  uploadId: UploadId,
  at: Initiated,
});
