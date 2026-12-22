// VD-320.09. Common Encryption (ISO/IEC 23001-7, scheme cbcs) put into the finished files of a locked episode where they lie:
// every tenth block of the pictures and all of the sound. cbcs is the scheme that both makers' phones and the browsers open, so
// one copy serves all. All episodes of a drama share one key, so one licence carries a viewer through all of them. The id of the
// key is the drama's id; the key itself is never written down, it comes out of the id and the seed.
//
// It knows the files of our own converter and no others: one fragment to a segment, the picture's track first.
import { createCipheriv, createHmac, randomBytes } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { Rendition } from "./convert.ts";

export interface Lock {
  /** 32 hex digits, for everybody to see. */
  id: string;
  key: Buffer;
  iv: Buffer;
}
export const contentKey = (seed: string, id: string): Buffer =>
  createHmac("sha256", seed).update(id).digest().subarray(0, 16);

const BLOCK = 16;
/** Bytes at the head of a picture that stay open. A phone's protected decoder must read the slice header there; ours never
 * reach 32 bytes. */
const HEAD = 64;
const COMMON = "1077efecc0b24d02ace33c1e52e2fb4b";

const u32 = (...numbers: number[]): Buffer => {
  const bytes = Buffer.alloc(4 * numbers.length);
  for (const [i, n] of numbers.entries()) bytes.writeUInt32BE(n, 4 * i);
  return bytes;
};
function box(type: string, ...parts: Buffer[]): Buffer {
  const body = Buffer.concat(parts);
  return Buffer.concat([u32(body.length + 8), Buffer.from(type, "latin1"), body]);
}
/** A row of boxes, each with its type; the bytes are those of `row` itself. */
function boxes(row: Buffer): [type: string, box: Buffer][] {
  const found: [string, Buffer][] = [];
  for (let at = 0; at < row.length;) {
    const size = row.readUInt32BE(at);
    if (size < 8) throw new Error("a box without an end");
    found.push([row.toString("latin1", at + 4, at + 8), row.subarray(at, at + size)]);
    at += size;
  }
  return found;
}

const pick = (row: Buffer, wanted: string): Buffer[] =>
  boxes(row).flatMap(([type, one]) => (type === wanted ? [one] : []));
const runs = (track: Buffer): Buffer[] => pick(track.subarray(8), "trun");

/** The start file: which boxes are entered, with the bytes before their first child, and what a sealed track is called. */
const INSIDE = new Map([
  ...(["moov", "trak", "mdia", "minf", "stbl"] as const).map((type) => [type, 8] as const),
  ["stsd", 16],
]);
const TRACKS = new Map([
  ["avc1", { sealed: "encv", pattern: 0x19 }],
  ["mp4a", { sealed: "enca", pattern: 0 }],
]);
const pssh = ({ id }: Lock): Buffer =>
  box("pssh", u32(1 << 24), Buffer.from(COMMON + "00000001" + id + "00000000", "hex"));

/** What a player must know before it asks for a key: the old name of the track, the scheme, the key's id and the start value. */
function scheme(type: string, pattern: number, { id, iv }: Lock): Buffer {
  const rule = Buffer.from([0, pattern, 1, 0]);
  const tenc = box("tenc", u32(1 << 24), rule, Buffer.from(id, "hex"), Buffer.from([BLOCK]), iv);
  const schm = box("schm", u32(0), Buffer.from("cbcs"), u32(1 << 16));
  return box("sinf", box("frma", Buffer.from(type)), schm, box("schi", tenc));
}
function sealedStart(row: Buffer, lock: Lock): Buffer {
  const made = boxes(row).map(([type, old]) => {
    const track = TRACKS.get(type);
    if (track) return box(track.sealed, old.subarray(8), scheme(type, track.pattern, lock));
    const from = INSIDE.get(type);
    if (from === undefined) return old;
    const inner = [old.subarray(8, from), sealedStart(old.subarray(from), lock)];
    return box(type, ...inner, ...(type === "moov" ? [pssh(lock)] : []));
  });
  return Buffer.concat(made);
}

/** Encrypts one block in `every` as one chain. What does not fill a block stays open. */
function hide(bytes: Buffer, { key, iv }: Lock, every: number): void {
  const count = Math.ceil(Math.floor(bytes.length / BLOCK) / every);
  const blocks = Buffer.allocUnsafe(BLOCK * count);
  const step = BLOCK * every;
  for (let i = 0; i < count; i++) bytes.copy(blocks, BLOCK * i, step * i, step * i + BLOCK);
  const hidden = createCipheriv("aes-128-cbc", key, iv).setAutoPadding(false).update(blocks);
  for (let i = 0; i < count; i++) hidden.copy(bytes, step * i, BLOCK * i, BLOCK * (i + 1));
}

/** Hides the slices of one picture and answers the note that tells a player which of its bytes are open. */
function hidePicture(sample: Buffer, lock: Lock): Buffer {
  const parts: Buffer[] = [];
  const note = (open: number, hidden: number) => {
    const part = Buffer.alloc(6);
    part.writeUInt16BE(open);
    part.writeUInt32BE(hidden, 2);
    parts.push(part);
  };
  let open = 0;
  for (let at = 0; at < sample.length;) {
    const size = 4 + sample.readUInt32BE(at);
    const type = sample.readUInt8(at + 4) & 31;
    const clear = type === 1 || type === 5 ? Math.min(size, HEAD) : size;
    open += clear;
    if (size > clear) {
      hide(sample.subarray(at + clear, at + size), lock, 10);
      note(open, size - clear);
      open = 0;
    }
    at += size;
  }
  if (open > 0) note(open, 0);
  return Buffer.concat([Buffer.from([0, parts.length]), ...parts]);
}

/** The samples of one track, in order. A run names where it begins, counted from the fragment, and the size of each. */
function samples(file: Buffer, fragment: number, track: Buffer): Buffer[] {
  return runs(track).flatMap((run) => {
    const flags = run.readUInt32BE(8);
    const sizes = (flags & 4) === 0 ? 20 : 24;
    const step = (flags & 0x8_00) === 0 ? 4 : 8;
    let at = fragment + run.readInt32BE(16);
    return Array.from({ length: run.readUInt32BE(12) }, (_, i) => {
      const from = at;
      at += run.readUInt32BE(sizes + step * i);
      return file.subarray(from, at);
    });
  });
}

const grow = (bytes: Buffer, at: number, more: number) =>
  bytes.writeUInt32BE(bytes.readUInt32BE(at) + more, at);

/** One segment: its samples are hidden in place, and the notes go in at the end of the picture's track. */
function sealedSegment(file: Buffer, lock: Lock): Buffer {
  const [fragment = file] = pick(file, "moof");
  const [picture, ...sound] = pick(fragment.subarray(8), "traf");
  if (!picture) throw new Error("a segment without a picture");
  const start = fragment.byteOffset - file.byteOffset;
  const notes = samples(file, start, picture).map((sample) => hidePicture(sample, lock));
  for (const track of sound) for (const one of samples(file, start, track)) hide(one, lock, 1);
  const lengths = Buffer.from(notes.map(({ length }) => length));
  const saiz = box("saiz", u32(0), Buffer.from([0]), u32(notes.length), lengths);
  const senc = box("senc", u32(2, notes.length), ...notes);
  const end = picture.byteOffset - fragment.byteOffset + picture.length;
  const saio = box("saio", u32(0, 1, end + saiz.length + 20 + 16));
  const more = saiz.length + saio.length + senc.length;
  for (const run of [picture, ...sound].flatMap(runs)) grow(run, 16, more);
  for (const index of pick(file, "sidx")) grow(index, 40, more);
  grow(fragment, 0, more);
  grow(picture, 0, more);
  const cut = start + end;
  return Buffer.concat([file.subarray(0, cut), saiz, saio, senc, file.subarray(cut)]);
}

/** Seals every quality with the key of its drama. */
export async function seal(
  dir: string,
  renditions: readonly Rendition[],
  [seed, drama]: readonly [seed: string, drama: string],
): Promise<Lock> {
  const id = drama.replaceAll("-", "");
  const lock = { id, key: contentKey(seed, id), iv: randomBytes(BLOCK) };
  for (const { w, segments } of renditions) {
    const folder = join(dir, String(w));
    const rewrite = async (name: string, by: (file: Buffer, lock: Lock) => Buffer) =>
      writeFile(join(folder, name), by(await readFile(join(folder, name)), lock));
    await rewrite("init.mp4", sealedStart);
    for (const { name } of segments) await rewrite(name, sealedSegment);
  }
  return lock;
}

/** Says in every list which key its files need. */
export async function nameKey(
  dir: string,
  renditions: readonly Rendition[],
  lock: Lock,
): Promise<void> {
  const line =
    `#EXT-X-KEY:METHOD=SAMPLE-AES,URI="data:text/plain;base64,${pssh(lock).toString("base64")}",` +
    `KEYFORMAT="urn:uuid:1077efec-c0b2-4d02-ace3-3c1e52e2fb4b",KEYFORMATVERSIONS="1"\n`;
  for (const { w } of renditions) {
    const list = join(dir, String(w), "index.m3u8");
    const text = await readFile(list, "utf8");
    await writeFile(
      list,
      text.replace(/^#EXT-X-MAP:.*\n/mu, (map) => map + line),
    );
  }
}
