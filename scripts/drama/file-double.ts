// TEST-DOUBLE(provider=cloudfront+bunny, paid=yes): how both suppliers send a file, for edge-double.ts: whole, a part of it, or the
// word that it has not changed.
import { createHash } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import { extname } from "node:path";

const TYPES: Record<string, string> = {
  ".m3u8": "application/vnd.apple.mpegurl",
  ".mp4": "video/mp4",
  ".m4s": "video/iso.segment",
  ".jpg": "image/jpeg",
  ".vtt": "text/vtt",
};
/** The first and last byte that a caller asks for, or null for the whole file. */
function partOf(asked: string | undefined, length: number): [number, number] | null {
  const [, from, to = ""] = /^bytes=(\d+)-(\d*)$/u.exec(asked ?? "") ?? [];
  if (from === undefined) return null;
  return [Number(from), to === "" ? length - 1 : Math.min(Number(to), length - 1)];
}

/** No address is ever written twice (pack.ts), so a file is kept for a year. */
export function sendFile(
  req: IncomingMessage,
  res: ServerResponse,
  { path, file }: { path: string; file: Buffer },
): void {
  const etag = `"${createHash("sha1").update(file).digest("base64url")}"`;
  res.setHeader("etag", etag);
  res.setHeader("content-type", TYPES[extname(path)] ?? "application/octet-stream");
  res.setHeader("cache-control", "public, max-age=31536000, immutable");
  res.setHeader("accept-ranges", "bytes");
  if (req.headers["if-none-match"] === etag) {
    res.writeHead(304).end();
    return;
  }
  const part = partOf(req.headers.range, file.length);
  const [from, to] = part ?? [0, file.length - 1];
  const headers = { "content-range": `bytes ${from}-${to}/${file.length}` };
  if (from >= file.length) res.writeHead(416).end();
  else if (part) res.writeHead(206, headers).end(file.subarray(from, to + 1));
  else res.writeHead(200, { "content-length": file.length }).end(file);
}
