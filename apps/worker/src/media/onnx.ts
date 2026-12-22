// The judge's model: Marqo/nsfw-image-detection-384 (Apache-2.0), a small vision transformer. Input `x` is one 384x384
// picture as planes of red, green and blue scaled to -1..1; output `y` is two raw numbers, NSFW first, then SFW.
// scripts/drama/fetch-judge-model.sh makes the file; it is 22 MB and not in the repository.
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { InferenceSession, Tensor } from "onnxruntime-node";
import { EDGE } from "./frames.ts";
import type { Judge } from "./judge.ts";

const MODEL = "8bf63da70c5df74b7074c9112e446107c3a282f86efdc75778c4adff30bd0681";
const PLANE = EDGE * EDGE;
/** One black picture: a worker that starts shows it to the judge to learn whether the judge is there. */
export const BLANK = new Uint8Array(3 * PLANE);

async function open(path: string, sha256: string): Promise<InferenceSession> {
  if (path === "") throw new Error("no judge model is configured");
  const bytes = await readFile(path);
  if (createHash("sha256").update(bytes).digest("hex") !== sha256)
    throw new Error("the judge model is not the pinned file");
  return InferenceSession.create(bytes, { intraOpNumThreads: 2, interOpNumThreads: 1 });
}

function planes(rgb: Uint8Array): Float32Array {
  const out = new Float32Array(3 * PLANE);
  for (let i = 0; i < PLANE; i++)
    for (let c = 0; c < 3; c++) out[c * PLANE + i] = (rgb[i * 3 + c] ?? 0) / 127.5 - 1;
  return out;
}

/** Opens the model at the first picture. A failed opening is tried again with the next file. */
export function onnxJudge(path: string, sha256 = MODEL): Judge {
  let session: Promise<InferenceSession> | undefined;
  return {
    name: `marqo-nsfw-384@${sha256.slice(0, 12)}`,
    score: async (rgb) => {
      session ??= open(path, sha256);
      let model: InferenceSession;
      try {
        model = await session;
      } catch (error) {
        session = undefined;
        throw error;
      }
      const { y } = await model.run({
        x: new Tensor("float32", planes(rgb), [1, 3, EDGE, EDGE]),
      });
      const [nsfw, sfw] = y?.data ?? [];
      return 1 / (1 + Math.exp(Number(sfw) - Number(nsfw)));
    },
  };
}
