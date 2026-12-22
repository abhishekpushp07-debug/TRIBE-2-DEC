// One drama of its own at an edge, for the tools that ask how an edge answers: its files in the store, its addresses, its purges.
import { randomBytes, randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import type { Store } from "@tribe/store";
import { openEdge, type Signed, type Signer } from "../../apps/api/dist/src/drama/playback/edge.js";
import type { Purge } from "../../apps/worker/dist/src/watch/edge.js";
import { type Answer, ask, type Ask, targetOf } from "./edge-client.ts";
import type { Settings } from "./purge-double.ts";

const DAY = 24 * 3600;
export const FILE = "360/000.m4s";
export const hex = (bytes: number): string => randomBytes(bytes).toString("hex");

export interface Site {
  env: Settings;
  store: Pick<Store, "putJson" | "remove">;
  purge: Purge;
}
function signerOf(env: Settings): Signer {
  const set = (name: string): string => env[name] ?? "";
  const sign = openEdge({
    EDGE_SUPPLIER: set("EDGE_SUPPLIER"),
    EDGE_BASE_URL: set("EDGE_BASE_URL"),
    EDGE_KEY_ID: set("EDGE_KEY_ID"),
    EDGE_SIGNING_KEY: set("EDGE_SIGNING_KEY"),
  });
  if (!sign) throw new Error("Invalid EDGE_SUPPLIER");
  return sign;
}

/** A drama of its own with one package; its one file holds the text "abcd". */
export class Stage {
  readonly drama = randomUUID();
  readonly pack = hex(16);
  readonly bare = `/p/${this.drama}/${this.pack}/${FILE}`;
  /** A file that is not there at first. */
  readonly late = `${this.pack}/360/001.m4s`;
  readonly #site: Site;
  readonly #sign: (folder: string, seconds: number, number?: string) => Signed;
  constructor(site: Site) {
    this.#site = site;
    const sign = signerOf(site.env);
    this.#sign = (folder, seconds, number) =>
      sign(folder, Math.floor(Date.now() / 1000) + seconds, number);
  }
  /** The address of a file with a pass that ends in so many seconds, and with the number of that pass. */
  pass(seconds = 600, file = `${this.pack}/${FILE}`, number = hex(8)): string {
    return targetOf(this.#sign(`p/${this.drama}/`, seconds, number), file);
  }
  /** A pass for another drama, written onto the path of this one. */
  borrowed(): string {
    const other = randomUUID();
    const address = targetOf(this.#sign(`p/${other}/`, 600, hex(8)), `${this.pack}/${FILE}`);
    return address.replace(`/p/${other}/`, `/p/${this.drama}/`);
  }
  /** The address that all viewers of a free package share; `path` is the package that the client asks for with it. */
  shared(pack = this.pack, path = pack): string {
    const address = targetOf(this.#sign(`p/${this.drama}/${pack}/`, 600), FILE);
    return address.replace(`/${pack}/${FILE}`, `/${path}/${FILE}`);
  }
  ask(what: Ask): Promise<Answer> {
    return ask(this.#site.env.EDGE_BASE_URL ?? "", what);
  }
  put(text: string, file = `${this.pack}/${FILE}`): () => Promise<void> {
    return () => this.#site.store.putJson(`p/${this.drama}/${file}`, text, DAY);
  }
  drop = (): Promise<void> => this.#site.store.remove(`p/${this.drama}/${this.pack}/`);
  /** Empties a folder at the edge and waits until the supplier says that it is done. */
  purge(folder = `p/${this.drama}/${this.pack}/`): () => Promise<void> {
    return async () => {
      const reference = randomUUID();
      while (!(await this.#site.purge([folder], reference))) await sleep(5_000);
    };
  }
}
