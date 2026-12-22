// VD-217.03, VD-217.04. The bytes of a caption file: read here and not by the JSON parser, up to 1 MB, and turned into letters
// only when every one of them is certain. A guess would put question marks before millions of people.
import type { Request } from "express";
import { BrokenCaptions, CAPTION_BYTES, LOST } from "@tribe/validators";
import { Refused } from "../catalogue/reply";

/** The whole file, or a refusal at the first byte too many. What still arrives after that is thrown away. */
export function bytesOf(req: Request): Promise<Buffer> {
  return new Promise((ok, refuse) => {
    const tooLarge = () => {
      refuse(new Refused("UPLOAD_TOO_LARGE", { max_bytes: CAPTION_BYTES }));
    };
    const chunks: Buffer[] = [];
    let size = 0;
    if (Number(req.headers["content-length"]) > CAPTION_BYTES) tooLarge();
    req.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size <= CAPTION_BYTES) chunks.push(chunk);
      else tooLarge();
    });
    req.on("end", () => {
      ok(Buffer.concat(chunks));
    });
    req.on("error", () => {
      refuse(new Refused("VALIDATION_FAILED")); // the caller hung up
    });
  });
}

/** Enough letters to see that most of them became question marks. */
const SAMPLE = 20_000;
const count = (text: string, which: RegExp): number => text.match(which)?.length ?? 0;
/** The row, from 1, of the first sign that nobody can read, or null. */
function unreadable(text: string): number | null {
  const sample = text.slice(0, SAMPLE);
  const asked = count(sample, /\?/gu) > count(sample, /\p{L}/gu) ? text.indexOf("?") : -1;
  const lost = text.search(LOST);
  const at = lost < 0 ? asked : lost;
  return at < 0 ? null : count(text.slice(0, at), /\r\n|\r|\n/gu) + 1;
}

const codeOf = ([first, second]: Buffer): string => {
  if (first === 0xff && second === 0xfe) return "utf-16le";
  return first === 0xfe && second === 0xff ? "utf-16be" : "utf-8";
};
/** The letters of a file in UTF-8, or in UTF-16 that says so. */
export function lettersOf(bytes: Buffer): string {
  const text = new TextDecoder(codeOf(bytes)).decode(bytes);
  const line = unreadable(text);
  if (line === null) return text;
  // No arrow, however wide its letters are: another kind of file.
  const isCaptions = bytes.toString("latin1").replaceAll("\0", "").includes("-->");
  throw new BrokenCaptions(isCaptions ? "NOT_UTF8" : "NOT_CAPTIONS", {
    line: isCaptions ? line : 1,
  });
}
