// Marks a file carries about itself: C2PA content credentials and the IPTC digital source type. They are read from the
// metadata before conversion strips it. A mark that names a trained model labels the drama as made with AI (0023).
import { open, type FileHandle } from "node:fs/promises";

export interface Marks {
  c2pa: boolean;
  /** IPTC digital source types, as written in the file. */
  sources: string[];
  ai: boolean;
}

const MOST = 16 * 1024 * 1024; // a picture is under 10 MiB; metadata of a video is far smaller
const BOXES = 4096;

async function piece(f: FileHandle, at: number, bytes: number): Promise<Buffer> {
  const buffer = Buffer.alloc(Math.min(bytes, MOST));
  const { bytesRead } = await f.read(buffer, 0, buffer.length, at);
  return buffer.subarray(0, bytesRead);
}

/** Every top-level box of an MP4 or MOV except the picture data itself. */
async function boxes(f: FileHandle, size: number): Promise<Buffer> {
  const kept: Buffer[] = [];
  let at = 0;
  for (let i = 0; i < BOXES && at + 16 <= size; i++) {
    const head = await piece(f, at, 16);
    const short = head.readUInt32BE(0);
    const bytes = short === 1 ? Number(head.readBigUInt64BE(8)) : short;
    const end = short === 0 ? size : Math.min(at + bytes, size);
    if (end < at + 8) break;
    const metadata = /^(uuid|moov|meta)$/u.test(head.toString("latin1", 4, 8));
    if (metadata) kept.push(await piece(f, at, end - at));
    at = end;
  }
  return Buffer.concat(kept.slice(0, 8));
}

export async function readMarks(file: string): Promise<Marks> {
  const f = await open(file);
  try {
    const { size } = await f.stat();
    const first = (await piece(f, 4, 4)).toString("latin1");
    const mov = /^(ftyp|moov|mdat|free|skip|wide)$/u.test(first);
    const text = (await (mov ? boxes(f, size) : piece(f, 0, size))).toString("latin1");
    const found = text.matchAll(/digitalsourcetype\/([a-z]{3,60})/giu);
    const sources = [...new Set([...found].flatMap(([, name]) => name ?? []))].slice(0, 8);
    const ai = sources.some((name) => /trainedAlgorithmic|compositeSynthetic/iu.test(name));
    return { c2pa: /jumb[^]{4,64}c2pa/u.test(text), sources, ai };
  } finally {
    await f.close();
  }
}
