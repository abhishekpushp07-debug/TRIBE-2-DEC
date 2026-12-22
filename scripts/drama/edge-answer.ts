// How the edge double hands a file out: whole, in part, the head alone, or only that the phone has it already; at the speed of a
// line when one is given. The rights are settled before: nothing here looks at them again.
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import type { IncomingMessage, ServerResponse } from "node:http";
import { extname } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

const TYPES: Record<string, string> = {
  ".m3u8": "application/vnd.apple.mpegurl",
  ".mp4": "video/mp4",
  ".m4s": "video/iso.segment",
  ".jpg": "image/jpeg",
  ".vtt": "text/vtt",
};
const PIECES_A_SECOND = 10;
const NONE = ["ENOENT", "ENOTDIR", "EISDIR"];
/** Null when there is no such file; any other failure is a fault of the double. */
export async function readOrNull(path: string): Promise<Buffer | null> {
  try {
    return await readFile(path);
  } catch (error) {
    const code = error instanceof Error && "code" in error ? error.code : "";
    if (NONE.includes(String(code))) return null;
    throw error;
  }
}

const typeOf = (path: string) => TYPES[extname(path)] ?? "application/octet-stream";

/** The bytes that "bytes=4-9", "bytes=4-" or "bytes=-4" names; the whole file when it says something else. */
function partOf(range: string, size: number): [from: number, to: number] {
  const [, first = "", last = ""] = /^bytes=(\d*)-(\d*)$/u.exec(range) ?? [];
  if (first === "") return [last === "" ? 0 : Math.max(0, size - Number(last)), size];
  return [Number(first), last === "" ? size : Math.min(size, Number(last) + 1)];
}

/** Writes at `speed` bytes a second. A phone that went away ends it. */
async function trickle(res: ServerResponse, bytes: Buffer, speed: number): Promise<void> {
  const step = Math.ceil(speed / PIECES_A_SECOND);
  for (let at = 0; at < bytes.length && !res.destroyed; at += step) {
    res.write(bytes.subarray(at, at + step));
    await sleep(1000 / PIECES_A_SECOND);
  }
  res.end();
}

interface File {
  path: string;
  bytes: Buffer;
}
export async function give(
  req: IncomingMessage,
  res: ServerResponse,
  { path, bytes, speed }: File & { speed: number | undefined },
): Promise<void> {
  const tag = `"${createHash("sha256").update(bytes).digest("hex").slice(0, 32)}"`;
  if ([tag, "*"].includes(req.headers["if-none-match"] ?? "")) {
    res.writeHead(304, { etag: tag }).end();
    return;
  }
  const [from, to] = partOf(req.headers.range ?? "", bytes.length);
  if (from >= to) {
    res.writeHead(416, { "content-range": `bytes */${bytes.length}` }).end();
    return;
  }
  const partial = to - from < bytes.length;
  res.writeHead(partial ? 206 : 200, {
    "content-type": typeOf(path),
    "content-length": to - from,
    "accept-ranges": "bytes",
    etag: tag,
    ...(partial && { "content-range": `bytes ${from}-${to - 1}/${bytes.length}` }),
  });
  const body = bytes.subarray(from, to); // Node keeps it back when only the head was asked for
  if (speed === undefined) res.end(body);
  else await trickle(res, body, speed);
}
