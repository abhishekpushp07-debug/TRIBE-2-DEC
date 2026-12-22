// Marks a file carries about itself: C2PA content credentials and the IPTC digital source type. They are read from the
// metadata before conversion strips it. A mark that names a trained model labels the drama as made with AI (0023).
import { open, type FileHandle } from "node:fs/promises";

export interface Marks {
  c2pa: boolean;
  /** IPTC digital source types, as written in the file. */
  sources: string[];
  /** unknown: there is a mark that cannot be read, so nobody may call the file clean. */
  ai: "yes" | "none" | "unknown";
}

const MOST = 16 * 1024 * 1024; // a picture is under 10 MiB; metadata of a video is far smaller
const BOXES = 4096;
/** The id of the box that holds content credentials in an MP4. */
const CREDENTIALS = Buffer.from("d8fec3d61b0e483c92975828877ec481", "hex").toString("latin1");

async function piece(f: FileHandle, at: number, bytes: number): Promise<Buffer> {
  const buffer = Buffer.alloc(Math.min(bytes, MOST));
  const { bytesRead } = await f.read(buffer, 0, buffer.length, at);
  return buffer.subarray(0, bytesRead);
}

interface Text {
  text: string;
  /** Some of the metadata is missing or was too much to read. */
  cut: boolean;
}
/** The next top-level box: its type, where it ends as it claims, and where it really ends. */
async function boxAt(f: FileHandle, at: number, size: number) {
  const head = await piece(f, at, 16);
  const short = head.readUInt32BE(0);
  const bytes = short === 1 ? Number(head.readBigUInt64BE(8)) : short;
  const claimed = short === 0 ? size : at + bytes;
  return { type: head.toString("latin1", 4, 8), claimed, end: Math.min(claimed, size) };
}

/** Every top-level box of an MP4 or MOV except the picture data itself. */
async function boxes(f: FileHandle, size: number): Promise<Text> {
  const found: Text = { text: "", cut: false };
  let at = 0;
  for (let i = 0; i < BOXES && at + 16 <= size; i++) {
    const { type, claimed, end } = await boxAt(f, at, size);
    if (end < at + 8) break;
    if (/^(uuid|moov|meta)$/u.test(type)) {
      found.cut ||= claimed > size || end - at + found.text.length > MOST;
      if (found.text.length < MOST) found.text += (await piece(f, at, end - at)).toString("latin1");
    }
    at = end;
  }
  return found;
}

export async function readMarks(file: string): Promise<Marks> {
  const f = await open(file);
  try {
    const { size } = await f.stat();
    const first = (await piece(f, 4, 4)).toString("latin1");
    const mov = /^(ftyp|moov|mdat|free|skip|wide)$/u.test(first);
    const { text, cut } = mov
      ? await boxes(f, size)
      : { text: (await piece(f, 0, size)).toString("latin1"), cut: size > MOST };
    const found = text.matchAll(/digitalsourcetype\/([a-z]{3,60})/giu);
    const sources = [...new Set([...found].flatMap(([, name]) => name ?? []))].slice(0, 8);
    const made = sources.some((name) => /trainedAlgorithmic|compositeSynthetic/iu.test(name));
    const c2pa = /jumb[^]{4,64}c2pa/u.test(text) || text.includes(CREDENTIALS);
    if (made) return { c2pa, sources, ai: "yes" };
    const unread = cut || (c2pa && sources.length === 0);
    return { c2pa, sources, ai: unread ? "unknown" : "none" };
  } finally {
    await f.close();
  }
}
