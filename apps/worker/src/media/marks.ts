// Marks a file carries about itself: C2PA content credentials and the IPTC digital source type. They are read from the
// metadata before conversion strips it. A mark that names a trained model labels the drama as made with AI (0023).
import { open, type FileHandle } from "node:fs/promises";

export interface Marks {
  c2pa: boolean;
  /** IPTC digital source types, as written in the file. */
  sources: string[];
  /** unknown: there is a mark that cannot be read, so nobody may call the file clean. */
  ai: "yes" | "none" | "unknown";
  /** The tool that the file names as its AI maker, if it names one. */
  maker?: string;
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

/** Where a maker leaves its name, the surest first: the tool of an action and the program that wrote the claim of content
 * credentials (the text of CBOR that follows), then the words of an XMP packet. */
const NAMES = [
  /softwareAgent(?:[\u0080-\u00bf]+[^]{0,200}?dname)?/gu,
  /claim_generator_info[\u0080-\u00bf]+[^]{0,200}?dname/gu,
  /claim_generator(?!_info)/gu,
  /AISystemUsed(?:="|>)([^"<]{1,200})/gu,
  /photoshop:Credit(?:="|>)([^"<]{1,200})/gu,
  /CreatorTool(?:="|>)([^"<]{1,200})/gu,
];
/** One or two bytes in front of a text say how long it is; a text over 255 bytes is no name. */
function cborText(text: string, at: number): string {
  const size = text.charCodeAt(at) - 0x60;
  if (size >= 0 && size < 24) return text.slice(at + 1, at + 1 + size);
  return size === 24 ? text.slice(at + 2, at + 2 + text.charCodeAt(at + 1)) : "";
}
/** The name nearest to the mark at `at`: an editor may have worked on the file before or after the AI tool. */
function makerOf(text: string, at: number): Pick<Marks, "maker"> {
  for (const place of NAMES) {
    const all = [...text.matchAll(place)];
    const [near] = all.sort((a, b) => Math.abs(a.index - at) - Math.abs(b.index - at));
    if (!near) continue;
    const raw = near[1] ?? cborText(text, near.index + near[0].length);
    const name = Buffer.from(raw, "latin1")
      .toString()
      .replaceAll(/[^\p{L}\p{M}\p{N}._+&-]+/gu, " ");
    const [maker = ""] = /^.{1,60}/u.exec(name.trim()) ?? [];
    if (maker !== "") return { maker };
  }
  return {};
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
    const found = [...text.matchAll(/digitalsourcetype\/([a-z]{3,60})/giu)];
    const sources = [...new Set(found.flatMap(([, name]) => name ?? []))].slice(0, 8);
    const made = found.find(([, name = ""]) =>
      /trainedAlgorithmic|compositeSynthetic/iu.test(name),
    );
    const c2pa = /jumb[^]{4,64}c2pa/u.test(text) || text.includes(CREDENTIALS);
    if (made) return { c2pa, sources, ai: "yes", ...makerOf(text, made.index) };
    const unread = cut || (c2pa && sources.length === 0);
    return { c2pa, sources, ai: unread ? "unknown" : "none" };
  } finally {
    await f.close();
  }
}
