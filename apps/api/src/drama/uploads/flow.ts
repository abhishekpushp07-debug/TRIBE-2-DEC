// VD-202 to VD-205. The upload between the phone, the store and the row. The bytes go from the phone to the store alone,
// and every step can be repeated: what has already happened is looked up at the store, never assumed.
import { loadConfig, systemClock } from "@tribe/policy";
import {
  GRANT_SECONDS,
  StoreUnavailable,
  openStore,
  type Grant,
  type Part,
  type Store,
} from "@tribe/store";
import { UPLOAD_PART_BYTES, type UploadStartInput } from "@tribe/validators";
import { command } from "../../commands";
import { type ActorContext, db, withActor } from "../../db";
import { isIdempotencyKey } from "../../inputs/api";
import type { Response as Outcome } from "../../receipts/api";
import { Refusal, expire, keepStoreId, queue, readUpload, reserve, type Upload } from "./rows";

/** Who is asking, and the store that is on. */
export interface Desk {
  store: Store;
  actor: ActorContext;
}
export const configuredStore = (): Store | null => openStore(loadConfig("api"));
/** What the caller is told when the work ended early; undefined for a fault of our own. */
export function refusalOf(error: unknown): Refusal | undefined {
  if (error instanceof Refusal) return error;
  return error instanceof StoreUnavailable ? new Refusal("STORE_UNAVAILABLE") : undefined;
}

/** What a creator sees of an upload. The store's key and ids stay here. */
interface View {
  id: string;
  drama_id: string;
  episode_id?: string | undefined;
  kind: string;
  type: string;
  state: string;
  reason?: string | undefined;
  bytes: number;
  part_bytes: number;
  parts_total: number;
  present?: number[] | undefined;
  job?: { step: string; percent: number | null } | undefined;
  expires_at: string;
}

const partBytes = ({ kind, bytes }: Upload) => (kind === "cover" ? bytes : UPLOAD_PART_BYTES);
const numbersOf = ({ checksums }: Upload) => checksums.map((_, i) => i + 1);

/** The piece a part number stands for: its place, exact length and checksum. */
function piece(upload: Upload, number: number) {
  const size = partBytes(upload);
  const bytes = Math.min(size, upload.bytes - (number - 1) * size);
  return { key: upload.object_key, bytes, checksum: upload.checksums[number - 1] ?? "" };
}
function fits(upload: Upload, part: Part): boolean {
  const { bytes, checksum } = piece(upload, part.number);
  return part.bytes === bytes && part.checksum === checksum;
}

function view(upload: Upload, present?: number[]): View {
  const { id, drama_id, episode_id, kind, type, state, reason, bytes, step, percent } = upload;
  return {
    id,
    drama_id,
    episode_id: episode_id ?? undefined,
    kind,
    type,
    state,
    reason: reason ?? undefined,
    bytes,
    part_bytes: partBytes(upload),
    parts_total: upload.checksums.length,
    present,
    job: step === null ? undefined : { step, percent },
    expires_at: upload.expires_at.toISOString(),
  };
}

async function mine(actor: ActorContext, id: string): Promise<Upload> {
  const found = await withActor(db(), actor, (c) => readUpload(c, id));
  if (!found) throw new Refusal("NOT_FOUND");
  return found;
}

/** A video that is still open always has a place at the store, also when an earlier start died before writing it down. */
async function opened({ store, actor }: Desk, upload: Upload): Promise<Upload> {
  const placed = upload.kind === "cover" || upload.upload_id !== null;
  if (placed || upload.state !== "uploading") return upload;
  const own = await store.open(upload.object_key, upload.type);
  const kept = await withActor(db(), actor, (c) => keepStoreId(c, upload.id, own));
  if (kept !== own) await store.abort(upload.object_key, own);
  if (kept === undefined) throw new Refusal("UPLOAD_CLOSED");
  return { ...upload, upload_id: kept };
}

/** What the store holds. `whole` means the finished file is already in its place. */
async function arrived(store: Store, upload: Upload): Promise<{ whole: boolean; parts: Part[] }> {
  const { kind, object_key: key, upload_id: storeId } = upload;
  if (kind === "cover") {
    const found = await store.head(key);
    return { whole: found !== null && fits(upload, { ...found, number: 1 }), parts: [] };
  }
  if (storeId === null) return { whole: false, parts: [] };
  const parts = await store.parts(key, storeId);
  if (parts) return { whole: false, parts: parts.filter((part) => fits(upload, part)) };
  if ((await store.head(key))?.bytes !== upload.bytes) throw new Refusal("UPLOAD_CLOSED");
  return { whole: true, parts: [] };
}
async function presentIn(store: Store, upload: Upload): Promise<number[]> {
  const { whole, parts } = await arrived(store, upload);
  return whole ? numbersOf(upload) : parts.map((part) => part.number);
}

export async function start(
  desk: Desk,
  drama: string,
  { key, input }: { key: unknown; input: UploadStartInput },
): Promise<Outcome<View | null>> {
  if (!isIdempotencyKey(key)) throw new Refusal("IDEMPOTENCY_KEY_REQUIRED");
  const request = { operation: "upload.start", key, body: { drama, ...input } };
  const out = await command(desk.actor, request, {
    effect: async (c) => ({ status: 201, ref: { id: await reserve(c, drama, input) } }),
    render: (c, ref) => readUpload(c, ref.id ?? ""),
  });
  const { body } = out;
  if (body === null || !("object_key" in body)) return { ...out, body };
  // After the commit: no store call ever waits inside a transaction, and what dies here the sweep removes.
  return { ...out, body: view(await opened(desk, body)) };
}

export async function read({ store, actor }: Desk, id: string): Promise<View> {
  const upload = await mine(actor, id);
  if (upload.state !== "uploading") return view(upload);
  return view(upload, await presentIn(store, upload));
}

async function sign(store: Store, upload: Upload, number: number): Promise<Grant> {
  const part = piece(upload, number);
  if (upload.upload_id === null) return store.signPut({ ...part, type: upload.type });
  return store.signPart({ ...part, uploadId: upload.upload_id, number });
}

interface Grants {
  parts: (Grant & { number: number })[];
  expires_at: string;
}
export async function grant(desk: Desk, id: string, numbers: number[]): Promise<Grants> {
  const found = await mine(desk.actor, id);
  if (found.state !== "uploading") throw new Refusal("UPLOAD_CLOSED");
  if (numbers.some((number) => number > found.checksums.length)) {
    throw new Refusal("VALIDATION_FAILED", { issues: [{ path: "numbers", code: "too_big" }] });
  }
  const upload = await opened(desk, found);
  const present = new Set(await presentIn(desk.store, upload));
  const until = systemClock.now().getTime() + GRANT_SECONDS * 1000;
  const missing = numbers.filter((number) => !present.has(number));
  const parts = await Promise.all(
    missing.map(async (number) => ({ number, ...(await sign(desk.store, upload, number)) })),
  );
  return { parts, expires_at: new Date(until).toISOString() };
}

/** Joins the parts. When the answer is lost, the object itself says whether the work was done. */
async function join(store: Store, upload: Upload, parts: Part[]): Promise<void> {
  const { object_key: key, upload_id: storeId, bytes } = upload;
  try {
    await store.complete(key, storeId ?? "", parts);
  } catch (error) {
    const found = await store.head(key);
    if (found?.bytes !== bytes) throw error;
  }
}

export async function finish(desk: Desk, id: string): Promise<View> {
  const { store, actor } = desk;
  const upload = await mine(actor, id);
  if (upload.state === "expired") throw new Refusal("UPLOAD_CLOSED");
  if (upload.state !== "uploading") return view(upload);
  const { whole, parts } = await arrived(store, upload);
  if (!whole) {
    const present = new Set(parts.map((part) => part.number));
    const missing = numbersOf(upload).filter((number) => !present.has(number));
    if (missing.length > 0) throw new Refusal("UPLOAD_INCOMPLETE", { missing });
    await join(store, upload, parts);
  }
  const now = await withActor(db(), actor, async (c) => {
    await queue(c, id);
    return readUpload(c, id);
  });
  if (now && now.state !== "expired") return view(now);
  // Cancelled or swept while the store was joining the parts: the file must not outlive the upload.
  await store.abandon(upload.object_key);
  throw new Refusal("UPLOAD_CLOSED");
}

export async function cancel({ store, actor }: Desk, id: string): Promise<View> {
  const upload = await withActor(db(), actor, async (c) => {
    await expire(c, id);
    return readUpload(c, id);
  });
  if (!upload) throw new Refusal("NOT_FOUND");
  if (upload.state !== "expired") throw new Refusal("MOVE_REFUSED");
  // The sweep does this again when the last address is dead, so a store that is down now changes nothing.
  await Promise.allSettled([store.abandon(upload.object_key)]);
  return view(upload);
}
