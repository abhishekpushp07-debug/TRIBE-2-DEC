// What the live page knows at one moment, and what a part of it is.
import type {
  ReadLiveAnswer,
  SplitLiveAnswer,
} from "../../../../packages/contracts/src/client.gen.ts";
import type { Outside } from "../../../../scripts/drama/outside-page.ts";
import type { Elem } from "./dom.ts";
import type { Drawn } from "./line.ts";
import type { Texts } from "./texts.ts";

export type Range = "hour" | "fortnight" | "year";
/** A group that was chosen: `way:value` as the API takes it, and its name. */
export interface Chosen {
  key: string;
  name: string;
}
export interface Scene {
  t: Texts;
  /** The time of the server, whatever this phone's clock says. */
  now: number;
  /** `away`: our API gives no answer, and what stands here is the last picture there is. */
  source: "api" | "away";
  picture: ReadLiveAnswer | null;
  outside: Outside | null;
  measure: Drawn;
  split: SplitLiveAnswer | null;
  /** Each inside the one before it. */
  inside: readonly Chosen[];
}
/** Made once; `draw` changes what it says. */
export interface Part {
  node: Elem;
  draw: (scene: Scene) => void;
}
