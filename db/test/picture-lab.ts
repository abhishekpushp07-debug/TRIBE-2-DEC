// The way of a post's pictures in one process: the API and the strict store as the phone meets them, the picture worker with a
// stand-in judge, the engine that takes files back, and the double of the edge that serves what the worker wrote.
import { type Bench, openShop, standIn } from "../../apps/worker/dist/test/media/shop.js";
import { type Edge, startEdge } from "../../scripts/drama/edge-double.ts";
import { adminClient } from "../testdb.mjs";
import { type Door, openDoor, type Upload } from "./phone-upload.ts";
import { type Person, World } from "./social-world.ts";
import { edgeSettings, takeDowns } from "./takedowns.ts";

interface Parts {
  w: World;
  bench: Bench;
  edge: Edge;
  door: Door;
  takeDowns: () => Promise<void>;
}
export class PictureLab {
  readonly w: World;
  readonly bench: Bench;
  readonly edge: Edge;
  /** Everything a takedown has to do at the store and the edge. */
  readonly takeDowns: () => Promise<void>;
  readonly #door: Door;
  constructor({ w, bench, edge, door, takeDowns: work }: Parts) {
    this.w = w;
    this.bench = bench;
    this.edge = edge;
    this.takeDowns = work;
    this.#door = door;
  }
  /** Sends one picture as the phone does. */
  send(who: Person, upload: Omit<Upload, "folder">): Promise<void> {
    return this.#door.send(this.w, who, { ...upload, folder: this.bench.at });
  }
  /** The picture worker takes the next one; `score` is what the judge thinks of it. */
  work(score = 0): Promise<string> {
    return this.bench.next("quick", { judge: standIn(() => score) });
  }
  /** One picture's bytes from the edge. */
  async bytes(address: string): Promise<{ status: number; body: Buffer }> {
    const answer = await fetch(address);
    return { status: answer.status, body: Buffer.from(await answer.arrayBuffer()) };
  }
  async close(): Promise<void> {
    await this.edge.close();
    this.#door.close();
    await this.w.close();
  }
}

/** Opened at the top of a test file: the shop closes itself when the file ends. */
export async function pictureLab(tag: string): Promise<PictureLab> {
  const [door, env] = [await openDoor(), await edgeSettings()];
  const w = await World.open(tag, "app.posts", { ...door.env, ...env });
  const bench = await openShop(tag, {
    ensureTemplate: () => Promise.resolve(),
    cloneDb: () => Promise.resolve({ name: w.name, urls: w.urls, drop: () => Promise.resolve() }),
    adminClient,
  });
  const edge = await startEdge(env, bench.at);
  return new PictureLab({ w, bench, edge, door, takeDowns: takeDowns(bench, env) });
}
