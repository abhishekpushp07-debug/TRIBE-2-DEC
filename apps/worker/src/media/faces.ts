// VD-715.10. A second look at what the nudity judge marked: may anybody in the picture be under 18? No model, no answer in time and
// no clear answer all count as yes there, so no marked file goes on without a person of the child safety lane.
import type { PoolClient } from "pg";
import { openLane, wordMarks } from "../safety/lane.ts";
import type { Asset } from "./jobs.ts";
import { CLEAN, inTime, type Judge } from "./judge.ts";

export interface AgeModel {
  readonly name: string;
  /** Whether anybody in this 384x384 RGB picture may be under 18. */
  young(rgb: Uint8Array): Promise<boolean>;
}
type Place = Pick<Asset, "drama_id" | "episode_id">;

/** The judge of one file, and what the age model saw beside it. */
export class Watch implements Judge {
  readonly name: string;
  readonly #judge: Judge;
  readonly #ages: AgeModel | undefined;
  #minor = false;
  /** Look at clean pictures too: the words around the file are sexual. */
  #all = false;
  constructor(judge: Judge, ages: AgeModel | undefined) {
    this.name = judge.name;
    this.#judge = judge;
    this.#ages = ages;
  }

  async score(rgb: Uint8Array): Promise<number> {
    const score = await this.#judge.score(rgb);
    const clean = score < CLEAN;
    if (!this.#minor && (this.#all || !clean)) this.#minor = await this.#young(rgb, !clean);
    return score;
  }
  async #young(rgb: Uint8Array, marked: boolean): Promise<boolean> {
    try {
      const asked: Promise<unknown> = this.#ages?.young(rgb) ?? Promise.resolve();
      const answer = await inTime(asked, 10_000);
      return typeof answer === "boolean" ? answer : marked;
    } catch {
      return marked;
    }
  }

  /** Reads the words before the pictures. */
  async read(c: PoolClient, { drama_id: drama }: Place): Promise<void> {
    this.#all = (await wordMarks(c, drama)).sexual;
  }
  /** VD-715.04: a minor and nudity, or one of them beside words that speak of the other. `worst` is the judge's worst score. */
  async close(
    c: PoolClient,
    { drama_id: drama, episode_id: episode }: Place,
    worst: number,
  ): Promise<void> {
    const naked = worst >= CLEAN;
    if (!this.#minor && !naked) return;
    const words = await wordMarks(c, drama);
    const minor = this.#minor || words.minor;
    if (!minor || !(naked || words.sexual)) return;
    await (episode === null ? openLane(c, "drama", drama) : openLane(c, "episode", episode));
  }
}
