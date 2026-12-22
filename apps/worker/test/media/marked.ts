// Files that say who made them, written as the makers write them: C2PA content credentials in an MP4, a JPEG or a PNG, and
// the IPTC words of an XMP packet in the same three.
import { crc32 } from "node:zlib";

const IPTC = "http://cv.iptc.org/newscodes/digitalsourcetype/";
export type Container = "mp4" | "jpg" | "png";
/** Where a maker leaves its name: the tool of the action, the program that wrote the claim, or a word of the packet. */
export type Way = "softwareAgent" | "claim_generator_info" | "claim_generator" | "xmp";
export interface Mark {
  source: string;
  maker: string;
  way: Way;
  /** Who worked on the file before: an action of its own, in front. */
  before?: string;
}

type Value = string | readonly Value[] | { readonly [name: string]: Value };
/** The first bytes of a CBOR item: what it is and how long. */
function head(kind: number, n: number): Buffer {
  const first = kind << 5;
  if (n < 24) return Buffer.from([first | n]);
  return n < 256 ? Buffer.from([first | 24, n]) : Buffer.from([first | 25, n >> 8, n & 255]);
}
const isList = (v: Value): v is readonly Value[] => Array.isArray(v);
/** Texts, lists and maps as CBOR: all that a content credential needs here. */
function cbor(v: Value): Buffer {
  if (typeof v === "string") return Buffer.concat([head(3, Buffer.byteLength(v)), Buffer.from(v)]);
  if (isList(v)) return Buffer.concat([head(4, v.length), ...v.map(cbor)]);
  const members = Object.entries(v);
  return Buffer.concat([head(5, members.length), ...members.flat().map(cbor)]);
}

function box(type: string, ...parts: readonly Buffer[]): Buffer {
  const body = Buffer.concat(parts);
  const size = Buffer.alloc(4);
  size.writeUInt32BE(body.length + 8);
  return Buffer.concat([size, Buffer.from(type, "latin1"), body]);
}
/** A JUMBF box with its label. */
const jumb = (label: string, ...parts: readonly Buffer[]): Buffer =>
  box("jumb", box("jumd", Buffer.alloc(16, 0x2e), Buffer.from(`\u0003${label}\0`)), ...parts);

/** The program that wrote the claim is the maker itself, or a library that says nothing about it. */
function claimOf({ maker, way }: Mark): Value {
  if (way === "claim_generator") return { claim_generator: maker };
  if (way === "claim_generator_info")
    return { claim_generator_info: [{ name: maker, version: "2.1" }] };
  return { claim_generator: "a-library/0.9" };
}
function credentials(mark: Mark): Buffer {
  const tool: Value = mark.way === "softwareAgent" ? { softwareAgent: { name: mark.maker } } : {};
  const action = { action: "c2pa.created", ...tool, digitalSourceType: IPTC + mark.source };
  const earlier = (softwareAgent: string): Value => ({
    action: "c2pa.opened",
    softwareAgent,
    digitalSourceType: `${IPTC}digitalCapture`,
  });
  const all = [...(mark.before === undefined ? [] : [earlier(mark.before)]), action];
  const actions = jumb("c2pa.actions", box("cbor", cbor({ actions: all })));
  const claim = jumb("c2pa.claim", box("cbor", cbor(claimOf(mark))));
  return jumb("c2pa", jumb("urn:uuid:test", jumb("c2pa.assertions", actions), claim));
}
const packet = ({ source, maker }: Mark): Buffer =>
  Buffer.from(
    `<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:Description Iptc4xmpExt:DigitalSourceType="${IPTC}${source}" photoshop:Credit="${maker}"/></x:xmpmeta>`,
  );

const hex = (text: string): Buffer => Buffer.from(text, "hex");
const CREDENTIALS = hex("d8fec3d61b0e483c92975828877ec481");
const XMP = hex("be7acfcb97a942e89c71999491e3afac");
/** One segment of a JPEG, right behind its first two bytes. */
function segment(jpg: Buffer, marker: number, body: Buffer): Buffer {
  const start = Buffer.from([0xff, marker, 0, 0]);
  start.writeUInt16BE(body.length + 2, 2);
  return Buffer.concat([jpg.subarray(0, 2), start, body, jpg.subarray(2)]);
}
/** One chunk of a PNG, right behind its header. */
function chunk(png: Buffer, type: string, body: Buffer): Buffer {
  const named = Buffer.concat([Buffer.from(type, "latin1"), body]);
  const [size, sum] = [Buffer.alloc(4), Buffer.alloc(4)];
  size.writeUInt32BE(body.length);
  sum.writeUInt32BE(crc32(named));
  return Buffer.concat([png.subarray(0, 33), size, named, sum, png.subarray(33)]);
}

/** The same file with the mark in it; every player and viewer still opens it. */
export function marked(kind: Container, plain: Buffer, mark: Mark): Buffer {
  const xmp = mark.way === "xmp";
  const body = xmp ? packet(mark) : credentials(mark);
  switch (kind) {
    case "mp4":
      return Buffer.concat([plain, box("uuid", xmp ? XMP : CREDENTIALS, body)]);
    case "jpg":
      return xmp
        ? segment(plain, 0xe1, Buffer.concat([Buffer.from("http://ns.adobe.com/xap/1.0/\0"), body]))
        : segment(plain, 0xeb, Buffer.concat([hex("4a50000100000001"), body]));
    case "png":
      return xmp
        ? chunk(plain, "iTXt", Buffer.concat([Buffer.from("XML:com.adobe.xmp\0\0\0\0\0"), body]))
        : chunk(plain, "caBX", body);
  }
}
