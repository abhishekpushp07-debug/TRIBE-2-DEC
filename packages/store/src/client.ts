// VD-201. The connection to one bucket, and every call through it: never inside a database transaction, at most 40 at once,
// ended after a few seconds when the store is silent, and never telling what the store said.
import { S3Client } from "@aws-sdk/client-s3";
import { outbound, type Config } from "@tribe/policy";

type Setting = "STORE_ENDPOINT" | "STORE_REGION" | "STORE_BUCKET" | "STORE_KEY_ID" | "STORE_SECRET";
export type Settings = Pick<Config, Setting>;

/** Below the SDK's own 50 sockets. */
const CALLS_AT_ONCE = 40;
const CALL_MS = 4000;

/** Carries only the supplier's error name: its message can hold a signed address. */
export class StoreUnavailable extends Error {
  override name = "StoreUnavailable";
}
const named = (error: unknown): string => (error instanceof Error ? error.name : "unknown");

export class Bucket {
  readonly client: S3Client;
  readonly name: string;
  readonly #waiting: (() => void)[] = [];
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
      await this.#turn();
      try {
        return await run({ abortSignal: AbortSignal.timeout(CALL_MS) });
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
