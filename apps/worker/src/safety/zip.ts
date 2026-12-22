// A zip any computer opens with a double click: every file packed on its own, then the list of them at the end.
import { promisify } from "node:util";
import { crc32, deflateRaw } from "node:zlib";

const deflate = promisify<Buffer, Buffer>(deflateRaw);
/** Names are UTF-8. */
const UTF8 = 0x0800;
const DEFLATE = 8;
/** 1 January 1980, the first day a zip can name: the real day stands in the page. */
const DAY = 0x0021;

/** What the file's own header and its line in the list have in common. */
function facts(name: Buffer, packed: Buffer, body: Buffer): Buffer {
  const b = Buffer.alloc(26);
  b.writeUInt16LE(20, 0);
  b.writeUInt16LE(UTF8, 2);
  b.writeUInt16LE(DEFLATE, 4);
  b.writeUInt16LE(DAY, 8);
  b.writeUInt32LE(crc32(body), 10);
  b.writeUInt32LE(packed.length, 14);
  b.writeUInt32LE(body.length, 18);
  b.writeUInt16LE(name.length, 22);
  return b;
}
function line(shared: Buffer, name: Buffer, at: number): Buffer {
  const rest = Buffer.alloc(14);
  rest.writeUInt32LE(at, 10);
  return Buffer.concat([Buffer.from("PK\x01\x02\x14\x00", "latin1"), shared, rest, name]);
}
export async function zip(files: ReadonlyMap<string, string>): Promise<Buffer> {
  const parts: Buffer[] = [];
  const list: Buffer[] = [];
  let at = 0;
  for (const [title, text] of files) {
    const [name, body] = [Buffer.from(title), Buffer.from(text)];
    const packed = await deflate(body);
    const shared = facts(name, packed, body);
    const part = Buffer.concat([Buffer.from("PK\x03\x04", "latin1"), shared, name, packed]);
    parts.push(part);
    list.push(line(shared, name, at));
    at += part.length;
  }
  const end = Buffer.alloc(22);
  end.write("PK\x05\x06", "latin1");
  end.writeUInt16LE(files.size, 8);
  end.writeUInt16LE(files.size, 10);
  end.writeUInt32LE(Buffer.concat(list).length, 12);
  end.writeUInt32LE(at, 16);
  return Buffer.concat([...parts, ...list, end]);
}
