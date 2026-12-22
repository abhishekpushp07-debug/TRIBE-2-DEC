// VD-202 to VD-205. The upload between the phone, the store and the row. The bytes go from the phone to the store alone,
// and every step can be repeated: what has already happened is looked up at the store, never assumed.
import { createHash } from "node:crypto";
import { loadConfig, systemClock } from "@tribe/policy";
import * as s3 from "@tribe/store";
import * as limits from "@tribe/validators";
import { command } from "../../commands";
import { type ActorContext, db, withActor } from "../../db";
import { isIdempotencyKey } from "../../inputs/api";
import * as rows from "./rows";
import { Refusal, type Upload } from "./rows";

/** Who is asking, and the store that is on. */
export interface Desk {
  store: s3.Store;
  actor: ActorContext;
}
export const configuredStore = (): s3.Store | null => s3.openStore(loadConfig("api"));
/** What the caller is told when the work ended early; undefined for a fault of our own. */
export function refusalOf(error: unknown): Refusal | undefined {
  return error instanceof s3.StoreUnavailable
    ? new Refusal("STORE_UNAVAILABLE")
    : rows.refusalIn(error);
}

/** What a creator sees of an upload. The store's key and ids stay here. */
interface View {
  id: string;
  drama_id?: string | undefined;
  post_id?: string | undefined;
  episode_id?: string | undefined;
  kind: string;
  type: string;
  state: string;
  reason?: string | undefined;
  notes?: string[] | undefined;
  bytes: number;
  part_bytes: number;
  parts_total: number;
  present?: number[] | undefined;
  job?: { step: string; percent: number | null } | undefined;
  expires_at: string;
}

const partBytes = ({ kind, bytes }: Upload) =>
  kind === "cover" ? bytes : limits.UPLOAD_PART_BYTES;
const numbersOf = ({ checksums }: Upload) => checksums.map((_, i) => i + 1);

/** The piece a part number stands for: its place, exact length and checksum. */
function piece(upload: Upload, number: number) {
  const size = partBytes(upload);
  const bytes = Math.min(size, upload.bytes - (number - 1) * size);
  return { key: upload.object_key, bytes, checksum: upload.checksums[number - 1] ?? "" };
}
function fits(upload: Upload, part: s3.Found & { number: number }): boolean {
  const { bytes, checksum } = piece(upload, part.number);
  return part.bytes === bytes && part.checksum === checksum;
}
/** The joined file: its size, and the checksum a store makes over the checksums of its parts. */
function isWhole({ bytes, checksums }: Upload, found: s3.Found | null): boolean {
  const sums = Buffer.concat(checksums.map((sum) => Buffer.from(sum ?? "", "base64")));
  const joined = `${createHash("sha256").update(sums).digest("base64")}-${checksums.length}`;
  return found?.bytes === bytes && (found.checksum ?? joined) === joined;
}

function view(upload: Upload, present?: number[]): View {
  const { id, drama_id, post_id, episode_id, kind, type, state, reason, bytes, step, percent } =
    upload;
  return {
    id,
    drama_id: drama_id ?? undefined,
    post_id: post_id ?? undefined,
    episode_id: episode_id ?? undefined,
    kind,
    type,
    state,
    reason: reason ?? undefined,
    notes: upload.notes.length > 0 ? upload.notes : undefined,
    bytes,
    part_bytes: partBytes(upload),
    parts_total: upload.checksums.length,
    present,
    job: step === null ? undefined : { step, percent },
    expires_at: upload.expires_at.toISOString(),
  };
}

async function mine(actor: ActorContext, id: string): Promise<Upload> {
  const found = await withActor(db(), actor, (c) => rows.readUpload(c, id));
  if (!found) throw new Refusal("NOT_FOUND");
  return found;
}

const JOIN_WAIT_MS = 3000;
const JOIN_LIFE_S = 120;
const EARLY: string[] = ["UPLOAD_CLOSED", "UPLOAD_INCOMPLETE"];
const inJoin = ({ joining_for: seconds }: Upload) => seconds !== null && seconds <= JOIN_LIFE_S;
/** Waits a moment when the store may still be joining the parts. Everything else is an end and is passed on. */
async function whileJoining(error: unknown, row: () => Promise<Upload>, until: number) {
  if (!(error instanceof Refusal && EARLY.includes(error.code))) throw error;
  const now = await row();
  if (now.state === "expired") throw rows.closed(now);
  if (!inJoin(now)) throw error;
  if (systemClock.now().getTime() > until) throw new Refusal("STORE_UNAVAILABLE");
  await new Promise((resolve) => setTimeout(resolve, 500));
}
/**
 * While the store joins the parts they are gone and the file is not there yet, which looks like an end. The mark on the row
 * tells the two apart: when it is young, this looks again for 3 seconds and then asks the caller to come back.
 */
const settled = <T>(
  row: () => Promise<Upload>,
  look: () => Promise<T>,
  until = systemClock.now().getTime() + JOIN_WAIT_MS,
): Promise<T> =>
  look().catch(async (error: unknown) => {
    await whileJoining(error, row, until);
    return settled(row, look, until);
  });

/** Opens the place at the store when the first part is about to go. An earlier try may have died before writing it down. */
async function opened({ store, actor }: Desk, upload: Upload): Promise<Upload> {
  if (upload.kind === "cover" || upload.upload_id !== null) return upload;
  const own = await store.open(upload.object_key, upload.type);
  const kept = await withActor(db(), actor, (c) => rows.keepStoreId(c, upload.id, own));
  if (kept !== own) await store.abort(upload.object_key, own);
  if (kept === undefined) throw new Refusal("UPLOAD_CLOSED");
  return { ...upload, upload_id: kept };
}

/** What the store holds. `whole` means the finished file is already in its place. */
async function arrived(
  store: s3.Store,
  upload: Upload,
): Promise<{ whole: boolean; parts: s3.Part[] }> {
  const { kind, object_key: key, upload_id: storeId } = upload;
  if (kind === "cover") {
    const found = await store.head(key);
    return { whole: found !== null && fits(upload, { ...found, number: 1 }), parts: [] };
  }
  if (storeId === null) return { whole: false, parts: [] };
  const parts = await store.parts(key, storeId);
  if (parts) return { whole: false, parts: parts.filter((part) => fits(upload, part)) };
  if (!isWhole(upload, await store.head(key))) throw new Refusal("UPLOAD_CLOSED");
  return { whole: true, parts: [] };
}
/** The numbers that arrived. The newest part moves the end of the upload to seven days after it. */
async function look({ store, actor }: Desk, upload: Upload): Promise<[Upload, number[]]> {
  const { whole, parts } = await arrived(store, upload);
  if (whole) return [upload, numbersOf(upload)];
  // A store that joins the parts may list none of them: nobody is told to send them again.
  if (inJoin(upload) && parts.length < upload.checksums.length) {
    throw new Refusal("UPLOAD_INCOMPLETE");
  }
  const present = parts.map((part) => part.number);
  const last = new Date(Math.max(0, ...parts.map((part) => part.at.getTime())));
  if (last.getTime() + 7 * 86_400_000 <= upload.expires_at.getTime()) return [upload, present];
  const ends = await withActor(db(), actor, (c) => rows.prolong(c, upload.id, last));
  return [{ ...upload, expires_at: ends ?? upload.expires_at }, present];
}

type Started = Awaited<ReturnType<typeof command<{ uploads: View[] } | null>>>;
interface Start {
  key: unknown;
  files: limits.UploadFile[];
}
/** One to a hundred files, all or none. No store call: what is never sent costs nothing there. */
export async function start(
  { actor }: Desk,
  drama: string,
  { key, files }: Start,
): Promise<Started> {
  if (!isIdempotencyKey(key)) throw new Refusal("IDEMPOTENCY_KEY_REQUIRED");
  const large = files.find((file) => file.bytes > limits.uploadMax(file.kind));
  if (large) throw new Refusal("UPLOAD_TOO_LARGE", { max_bytes: limits.uploadMax(large.kind) });
  const request = { operation: "upload.start", key, body: { drama, files } };
  return command(actor, request, {
    effect: async (c) => ({ status: 201, ref: { id: await rows.reserve(c, drama, files) } }),
    render: async (c, ref) => {
      const made = await rows.readStart(c, ref.id ?? "");
      return made.length === 0 ? null : { uploads: made.map((upload) => view(upload)) };
    },
  });
}

export async function read(desk: Desk, id: string): Promise<View> {
  return settled(
    () => mine(desk.actor, id),
    async () => {
      const upload = await mine(desk.actor, id);
      if (upload.state !== "uploading") return view(upload);
      return view(...(await look(desk, upload)));
    },
  );
}

async function sign(store: s3.Store, upload: Upload, number: number): Promise<s3.Grant> {
  const part = piece(upload, number);
  if (upload.upload_id === null) return store.signPut({ ...part, type: upload.type });
  return store.signPart({ ...part, uploadId: upload.upload_id, number });
}

interface Grants {
  parts: (s3.Grant & { number: number })[];
  expires_at: string;
}
/** Addresses for the parts that are not there yet with this very content. */
export async function grant(desk: Desk, id: string, parts: limits.UploadPart[]): Promise<Grants> {
  const noted = await withActor(db(), desk.actor, (c) => rows.depart(c, id, parts));
  const ready = await opened(desk, noted);
  const [upload, present] = await settled(
    () => mine(desk.actor, id),
    () => look(desk, ready),
  );
  const until = systemClock.now().getTime() + s3.GRANT_SECONDS * 1000;
  const missing = parts.map((part) => part.number).filter((number) => !present.includes(number));
  const signed = await Promise.all(
    missing.map(async (number) => ({ number, ...(await sign(desk.store, upload, number)) })),
  );
  return { parts: signed, expires_at: new Date(until).toISOString() };
}

/** Joins the parts. When the answer is lost, the object itself says whether the work was done. */
async function join({ store, actor }: Desk, upload: Upload, parts: s3.Part[]): Promise<void> {
  const { id, object_key: key, upload_id: storeId } = upload;
  try {
    const open = await withActor(db(), actor, (c) => rows.joining(c, id));
    if (!open || !(await store.complete(key, storeId ?? "", parts))) {
      throw new Refusal("UPLOAD_CLOSED");
    }
  } catch (error) {
    if (!isWhole(upload, await store.head(key))) throw error;
  }
}

export const finish = (desk: Desk, id: string): Promise<View> =>
  settled(
    () => mine(desk.actor, id),
    () => finishOnce(desk, id),
  );
async function finishOnce(desk: Desk, id: string): Promise<View> {
  const { store, actor } = desk;
  const upload = await mine(actor, id);
  if (upload.state === "expired") throw rows.closed(upload);
  if (upload.state !== "uploading") return view(upload);
  const { whole, parts } = await arrived(store, upload);
  if (!whole) {
    const present = new Set(parts.map((part) => part.number));
    const missing = numbersOf(upload).filter((number) => !present.has(number));
    if (missing.length > 0) throw new Refusal("UPLOAD_INCOMPLETE", { missing });
    await join(desk, upload, parts);
  }
  const now = await withActor(db(), actor, async (c) => {
    await rows.queue(c, upload);
    return rows.readUpload(c, id);
  });
  if (now && now.state !== "expired") return view(now);
  // Cancelled or swept while the store was joining the parts: the file must not outlive the upload.
  await store.abandon(upload.object_key);
  throw rows.closed(now ?? upload);
}

export async function cancel({ store, actor }: Desk, id: string): Promise<View> {
  const upload = await withActor(db(), actor, async (c) => {
    await rows.cancelled(c, id);
    return rows.readUpload(c, id);
  });
  if (!upload) throw new Refusal("NOT_FOUND");
  if (upload.state !== "expired") throw new Refusal("MOVE_REFUSED");
  // The sweep does this again when the last address is dead, so a store that is down now changes nothing.
  await Promise.allSettled([store.abandon(upload.object_key)]);
  return view(upload);
}
