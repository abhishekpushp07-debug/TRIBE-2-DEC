// A photo of a phone, with everything its camera writes into it.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ffmpeg } from "../../apps/worker/dist/test/media/shop.js";

/** What a camera leaves behind: its maker, the place and the file's name. */
const CAMERA = Buffer.from("\xff\xe1\0\0Exif\0\0Make Redmi GPS 28.6139 77.2090 IMG_7", "latin1");
CAMERA.writeUInt16BE(CAMERA.length - 2, 2);

/** `size` is width x height; the drawing goes through `folder`. */
export async function photo(folder: string, size = "1200x1600"): Promise<Buffer> {
  const file = join(folder, `photo-${size}.jpg`);
  await ffmpeg(`-f lavfi -i testsrc2=size=${size} -frames:v 1 ${file}`);
  const jpg = await readFile(file);
  return Buffer.concat([jpg.subarray(0, 2), CAMERA, jpg.subarray(2)]);
}
