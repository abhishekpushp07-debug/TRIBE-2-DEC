// Takes an MP4 apart and puts it together again, for the headers that a tool would not write.

export const u32 = (...numbers: number[]): Buffer => {
  const bytes = Buffer.alloc(4 * numbers.length);
  for (const [i, n] of numbers.entries()) bytes.writeUInt32BE((n % 2 ** 32) >>> 0, 4 * i);
  return bytes;
};
export const box = (type: string, ...parts: (Buffer | string)[]): Buffer => {
  const body = parts.map((part) => (typeof part === "string" ? Buffer.from(part, "latin1") : part));
  const length = body.reduce((sum, part) => sum + part.length, 8);
  return Buffer.concat([u32(length), Buffer.from(type, "latin1"), ...body]);
};
function boxesOf(bytes: Buffer): Buffer[] {
  const found: Buffer[] = [];
  for (let at = 0; at + 8 <= bytes.length; at += bytes.readUInt32BE(at))
    found.push(bytes.subarray(at, at + bytes.readUInt32BE(at)));
  return found;
}

/** Changes the first box at a path such as "moov trak tkhd". Of several tracks the one of the picture is taken. */
export function edit(bytes: Buffer, path: string, change: (whole: Buffer) => Buffer): Buffer {
  const [head = "", ...rest] = path.split(" ");
  const all = boxesOf(bytes);
  const at = all.findIndex(
    (one) => one.toString("latin1", 4, 8) === head && (head !== "trak" || one.includes("vmhd")),
  );
  const whole = all[at];
  if (!whole) throw new Error(`no ${path}`);
  const inside = () => box(head, edit(whole.subarray(8), rest.join(" "), change));
  return Buffer.concat(all.with(at, rest.length === 0 ? change(whole) : inside()));
}
