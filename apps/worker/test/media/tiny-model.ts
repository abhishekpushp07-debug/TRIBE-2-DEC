// A few hundred bytes of ONNX with the judge's own input and output: the mean of each colour plane, then two sums. Red
// raises output 0 and blue raises output 1, so a wrong plane order, layout, scale or output order gives another score.
import { createHash } from "node:crypto";

const varint = (n: number): Buffer => {
  const out: number[] = [];
  for (let rest = n; ; rest = Math.floor(rest / 128)) {
    if (rest < 128) return Buffer.from([...out, rest]);
    out.push((rest % 128) + 128);
  }
};
const int = (field: number, n: number) => Buffer.concat([varint(field * 8), varint(n)]);
const part = (field: number, body: Buffer | string): Buffer =>
  Buffer.concat([varint(field * 8 + 2), varint(Buffer.byteLength(body)), Buffer.from(body)]);
const all = (...parts: Buffer[]) => Buffer.concat(parts);

const value = (name: string, dims: number[]) => {
  const shape = all(...dims.map((d) => part(1, int(1, d))));
  return all(part(1, name), part(2, part(1, all(int(1, 1), part(2, shape)))));
};
const node = (type: string, inputs: string[], [output, ...extra]: [string, ...Buffer[]]) =>
  all(...inputs.map((i) => part(1, i)), part(2, output), part(4, type), ...extra);

const weights = Buffer.alloc(24);
weights.writeFloatLE(4, 0); // red -> output 0
weights.writeFloatLE(4, 20); // blue -> output 1
const axes = part(5, all(part(1, "axes"), int(8, 2), int(8, 3), int(20, 7)));
const flat = part(5, all(part(1, "keepdims"), int(3, 0), int(20, 2)));
const graph = all(
  part(1, node("ReduceMean", ["x"], ["m", axes, flat])),
  part(1, node("MatMul", ["m", "w"], ["y"])),
  part(2, "tiny"),
  part(5, all(int(1, 3), int(1, 2), int(2, 1), part(8, "w"), part(9, weights))),
  part(11, value("x", [1, 3, 384, 384])),
  part(12, value("y", [1, 2])),
);
export const TINY = all(int(1, 8), part(7, graph), part(8, all(part(1, ""), int(2, 13))));
export const TINY_SHA = createHash("sha256").update(TINY).digest("hex");
