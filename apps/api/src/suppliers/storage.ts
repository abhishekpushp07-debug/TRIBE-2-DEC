// D-186 and D-225. Object references never embed a person, original name or asset ID.
import { randomBytes } from "node:crypto";
import { systemClock, type Clock } from "@tribe/policy";

import {
  MULTIPART,
  readInventory,
  resumeUpload,
  validDigest,
  verifyParts,
  type Failure,
  type Manifest,
  type Target,
  type Upload,
  type Listing,
  type Page,
  type ResumeResult,
} from "./parts.ts";
export { resumeUpload } from "./parts.ts";

export function newObjectKey(): string {
  return randomBytes(16).toString("hex");
}

type PrivateGet = (request: { bucket: string; key: string; expiresIn: number }) => Promise<string>;
type Result = { kind: "private-read"; url: string } | { kind: "unavailable" };
interface Alert {
  kind: "private-read-rate";
  count: number;
  windowMs: number;
}
interface Monitoring {
  log: (message: string, fields: Record<string, number>) => void;
  notify?: Notify;
  clock?: Clock;
}
type Notify = (event: Alert) => void | Promise<void>;

const SECOND = 1000;
const PRIVATE_LIMIT = 400;

async function report({ log, notify }: Monitoring, count: number, missed: number): Promise<void> {
  const fields: Record<string, number> = { count, windowMs: SECOND };
  if (missed > 0) fields.missed = missed;
  log("storage_private_read_rate", fields);
  if (!notify) return;
  try {
    await notify({ kind: "private-read-rate", count, windowMs: SECOND });
  } catch {
    log("storage_private_read_alert_failed", fields);
  }
}

// One instance per private bucket. At most 1,000 time slots regardless of traffic.
function mintCounter(monitoring: Monitoring) {
  const clock = monitoring.clock ?? systemClock;
  const slots = new Map<number, number>();
  let count = 0;
  let previous = 0;
  let nextAlert = 0;
  let missed = 0;
  return () => {
    const now = Math.max(previous, clock.now().getTime());
    previous = now;
    for (const [at, n] of slots) {
      if (at > now - SECOND) break;
      count -= n;
      slots.delete(at);
    }
    slots.set(now, (slots.get(now) ?? 0) + 1);
    count++;
    if (count < PRIVATE_LIMIT || now < nextAlert) return;
    nextAlert = now + SECOND;
    const pending = missed;
    missed = 0;
    void report(monitoring, count, pending).catch(() => {
      missed += pending + 1;
    });
  };
}

const OBJECT_KEY = /^[a-f0-9]{32}$/u;

function privateOrigin(bucket: string): string {
  if (!/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/u.test(bucket)) throw new Error("Invalid private bucket");
  return "https://" + bucket + ".blr1.digitaloceanspaces.com/";
}

/** Construct once. Call only after checking the audience, visibility and current asset revision. */
export function privateReads(bucket: string, signGet: PrivateGet, monitoring: Monitoring) {
  const origin = privateOrigin(bucket);
  const minted = mintCounter(monitoring);
  return async (key: string): Promise<Result> => {
    if (!OBJECT_KEY.test(key)) return { kind: "unavailable" };
    let url: string;
    try {
      url = await signGet({ bucket, key, expiresIn: READ_SECONDS });
    } catch {
      return { kind: "unavailable" };
    }
    if (!exactGrant(url, origin + key, "get")) return { kind: "unavailable" };
    minted();
    return { kind: "private-read", url };
  };
}

interface PartHeaders {
  readonly "content-length": string;
  readonly "x-amz-checksum-sha256": string;
}
interface PutHeaders extends PartHeaders {
  readonly "x-amz-acl": "private";
}
interface Coordinates {
  uploadId: string;
  partNumber: number;
}
type PrivatePut = (request: {
  bucket: string;
  key: string;
  expiresIn: number;
  headers: PutHeaders;
}) => Promise<string>;
type UploadResult =
  { kind: "private-upload"; key: string; url: string; headers: PutHeaders } | Failure;

const READ_SECONDS = 120;
const PUT_SECONDS = 300;
const PART_SIGNED = "content-length;host;x-amz-checksum-sha256";
const SIGNED = "content-length;host;x-amz-acl;x-amz-checksum-sha256";

type Operation = "get" | "put" | Coordinates;
const rules = {
  get: { expires: READ_SECONDS, headers: "host" },
  put: { expires: PUT_SECONDS, headers: SIGNED },
  part: { expires: PUT_SECONDS, headers: PART_SIGNED },
};

// Verify the raw path before normalization. Never serialize a replacement for the SDK URL.
function exactGrant(url: unknown, target: string, op: Operation): boolean {
  if (typeof url !== "string" || !url.startsWith(target + "?") || url.includes("#")) return false;
  const parsed = URL.parse(url);
  if (parsed?.href !== url) return false;
  return boundOperation(parsed.searchParams, op);
}

function boundOperation(query: URLSearchParams, op: Operation): boolean {
  const single = (name: string) => {
    const values = query.getAll(name);
    return values.length === 1 ? values[0] : undefined;
  };
  const plain = !query.has("uploadId") && !query.has("partNumber");
  const matches =
    typeof op === "object"
      ? single("uploadId") === op.uploadId && single("partNumber") === String(op.partNumber)
      : plain;
  if (!matches) return false;
  const expected = rules[typeof op === "object" ? "part" : op];
  return (
    single("X-Amz-Expires") === String(expected.expires) &&
    single("X-Amz-SignedHeaders") === expected.headers &&
    Boolean(single("X-Amz-Signature"))
  );
}

/** Grant one small object after authorization and quota checks. Never accept the bytes. */
export function privateUploads(bucket: string, signPut: PrivatePut) {
  const origin = privateOrigin(bucket);
  return async (bytes: number, checksum: string): Promise<UploadResult> => {
    const small = Number.isInteger(bytes) && bytes > 0 && bytes < MULTIPART;
    if (!small || !validDigest(checksum)) return { kind: "invalid" };
    const key = newObjectKey();
    const headers: PutHeaders = Object.freeze({
      "content-length": String(bytes),
      "x-amz-acl": "private",
      "x-amz-checksum-sha256": checksum,
    });
    let url: string;
    try {
      url = await signPut({ bucket, key, headers, expiresIn: PUT_SECONDS });
    } catch {
      return { kind: "unavailable" };
    }
    if (!exactGrant(url, origin + key, "put")) return { kind: "unavailable" };
    return { kind: "private-upload", key, url, headers };
  };
}

type List = (request: Target & { after: number }) => Promise<Target & Page>;
type Sign = (request: PartRequest) => Promise<string>;

interface PartRequest extends Coordinates, Target {
  expiresIn: number;
  headers: PartHeaders;
}

type PartResult = Failure | { kind: "private-part"; url: string; headers: PartHeaders };

type PartSession =
  | {
      kind: "parts";
      missing: number[];
      grant: (partNumber: number, checksum: string) => Promise<PartResult>;
    }
  | Failure;

function invalidUpload({ key, uploadId }: Upload) {
  if (typeof key !== "string" || typeof uploadId !== "string") return true;
  return !OBJECT_KEY.test(key) || !uploadId.trim() || /\p{Cc}/u.test(uploadId);
}

export function privateParts(
  bucket: string,
  upload: Upload & { listing: Listing },
  sign: Sign,
): PartSession {
  if (invalidUpload(upload)) return { kind: "invalid" };
  const { key, uploadId, bytes, listing } = upload;
  return session({ bucket, key, uploadId }, resumeUpload(bytes, listing), sign);
}

/** Re-open after a break using only the authorized server record. */
export async function loadPrivateParts(
  bucket: string,
  upload: Upload,
  { list, sign }: { list: List; sign: Sign },
): Promise<PartSession> {
  privateOrigin(bucket);
  if (invalidUpload(upload)) return { kind: "invalid" };
  const { key, uploadId, bytes } = upload;
  const target = { bucket, key, uploadId };
  const plan = await readInventory(bytes, privatePages(target, list));
  return session(target, plan, sign);
}

/** Internal input to completion after authorization. Never accept a client listing. */
export async function preparePrivateCompletion(
  bucket: string,
  upload: Upload & { checksums: readonly string[] },
  list: List,
): Promise<Manifest> {
  privateOrigin(bucket);
  if (invalidUpload(upload)) return { kind: "invalid" };
  const { key, uploadId } = upload;
  const target = { bucket, key, uploadId };
  return verifyParts(upload, target, privatePages(target, list));
}

function privatePages(target: Target, list: List) {
  const { bucket, key, uploadId } = target;
  return async (after: number) => {
    const page = await list({ ...target, after });
    if (page.bucket !== bucket || page.key !== key || page.uploadId !== uploadId) return;
    return page;
  };
}

function session({ bucket, key, uploadId }: Target, plan: ResumeResult, sign: Sign): PartSession {
  if (plan.kind !== "parts") return plan;
  const origin = privateOrigin(bucket);
  const { totalParts, lastBytes, partBytes } = plan;
  const gaps = new Set(plan.missing);
  async function grant(partNumber: number, checksum: string): Promise<PartResult> {
    if (!gaps.has(partNumber) || !validDigest(checksum)) return { kind: "invalid" };
    const headers = Object.freeze({
      "content-length": String(partNumber === totalParts ? lastBytes : partBytes),
      "x-amz-checksum-sha256": checksum,
    });
    const part = { uploadId, partNumber };
    let url: string;
    try {
      url = await sign({ bucket, key, ...part, headers, expiresIn: PUT_SECONDS });
    } catch {
      return { kind: "unavailable" };
    }
    if (!exactGrant(url, origin + key, part)) return { kind: "unavailable" };
    return { kind: "private-part", url, headers };
  }
  return { kind: "parts", missing: plan.missing, grant };
}
