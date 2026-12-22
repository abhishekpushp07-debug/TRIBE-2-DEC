// Size and order checks on normalized upload records. No network settings or file bytes.
export const MULTIPART = 5 * 1024 * 1024;
const MAX_PARTS = 10_000;
const MAX_BYTES = 5_000_000_000_000;

interface Part {
  number: number;
  bytes: number;
  checksum?: string | undefined;
  etag?: string | undefined;
}

export interface Listing {
  truncated?: boolean | undefined;
  parts: readonly Part[];
}

export interface Page extends Listing {
  next?: number | undefined;
}

export interface Upload {
  key: string;
  uploadId: string;
  bytes: number;
  checksums: readonly string[];
}

export interface Target extends Pick<Upload, "key" | "uploadId"> {
  bucket: string;
}

export type Failure = { kind: "invalid" } | { kind: "unavailable" };
export type ResumeResult =
  | Failure
  | { kind: "parts"; partBytes: number; lastBytes: number; totalParts: number; missing: number[] };

function begin(bytes: number) {
  const whole = Number.isSafeInteger(bytes) && bytes >= MULTIPART && bytes <= MAX_BYTES;
  if (!whole) return;
  const partBytes = Math.max(MULTIPART, Math.ceil(bytes / MAX_PARTS));
  const totalParts = Math.ceil(bytes / partBytes);
  const lastBytes = bytes - partBytes * (totalParts - 1);
  const missing = new Set(Array.from({ length: totalParts }, (_, index) => index + 1));
  function take(part: Part) {
    const expected = part.number === totalParts ? lastBytes : partBytes;
    return part.bytes === expected && missing.delete(part.number);
  }
  function finish(): ResumeResult {
    return { kind: "parts", partBytes, lastBytes, totalParts, missing: [...missing] };
  }
  return { totalParts, take, finish };
}

/** A complete inventory can be in any order. Paged responses must advance in order. */
export function resumeUpload(bytes: number, listing: Listing): ResumeResult {
  const plan = begin(bytes);
  return plan ? inspect(plan, listing) : { kind: "invalid" };
}

export function inspect(plan: Inventory, listing: Listing): ResumeResult {
  if (listing.truncated !== false || listing.parts.length > plan.totalParts) {
    return { kind: "unavailable" };
  }
  for (const part of listing.parts) {
    if (!plan.take(part)) return { kind: "unavailable" };
  }
  return plan.finish();
}

type Inventory = NonNullable<ReturnType<typeof begin>>;
export type Checked = Inventory & { expected: readonly string[] };
type Read = (after: number) => Promise<Page | undefined>;

function consume(plan: Inventory, after: number, page: Page): number | undefined {
  if (page.parts.length > plan.totalParts - after) return;
  let last = after;
  for (const part of page.parts) {
    if (part.number <= last || !plan.take(part)) return;
    last = part.number;
  }
  if (page.truncated === true && (last <= after || last >= plan.totalParts)) return;
  return last;
}

// Each request needs the previous response. Consume the parts before asking for another page.
export async function readInventory(
  plan: Inventory,
  read: Read,
  after: number,
): Promise<ResumeResult> {
  const failed: ResumeResult = { kind: "unavailable" };
  try {
    const page = await read(after);
    if (!page) return failed;
    const last = consume(plan, after, page);
    if (last === undefined) return failed;
    if (page.truncated === false && page.next === undefined) return plan.finish();
    if (page.truncated !== true || page.next !== last) return failed;
    return await readInventory(plan, read, last);
  } catch {
    return failed;
  }
}

export function validDigest(value: string): boolean {
  if (typeof value !== "string" || value.length !== 44) return false;
  const bytes = Buffer.from(value, "base64");
  return bytes.length === 32 && bytes.toString("base64") === value;
}

interface Receipt {
  partNumber: number;
  etag: string;
}
export type Manifest = Failure | (Target & { kind: "manifest"; parts: Receipt[] });

function validTag(value: string | undefined): value is string {
  return typeof value === "string" && value.trim().length > 0 && !/\p{Cc}/u.test(value);
}

function hasCount(checksums: readonly string[], count: number): boolean {
  return Array.isArray(checksums) && checksums.length === count;
}

/** A grant and its final receipt must refer to the same bytes in the same slot. */
export function checkedInventory(upload: Pick<Upload, "bytes" | "checksums">): Checked | undefined {
  const plan = begin(upload.bytes);
  if (!plan || !hasCount(upload.checksums, plan.totalParts)) return;
  const expected = [...upload.checksums];
  if (!expected.every(validDigest)) return;
  const take = (part: Part) => part.checksum === expected[part.number - 1] && plan.take(part);
  return { ...plan, expected, take };
}

/** Check the supplier's verified digest independently of its opaque ETag. */
export async function verifyParts(plan: Checked, target: Target, read: Read): Promise<Manifest> {
  const parts: Receipt[] = [];
  const take = (part: Part) => {
    const { number, etag } = part;
    if (!validTag(etag) || !plan.take(part)) return false;
    parts.push({ partNumber: number, etag });
    return true;
  };
  const result = await readInventory({ ...plan, take }, read, 0);
  if (result.kind !== "parts" || result.missing.length !== 0) return { kind: "unavailable" };
  return { kind: "manifest", ...target, parts };
}
