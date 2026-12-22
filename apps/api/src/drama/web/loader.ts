// VD-322.01 and .06: how the bytes of an episode reach the browser. One segment after the other, each handed on while it still
// arrives, so that the first picture shows long before its segment is whole. Runs in the browser.
import { type Main, type Parts, type Quality, readMain, readParts } from "./playlist";
import type { Address } from "./told";

/** Why nothing more comes: no network, too slow a network, or an edge that says no. */
export type Trouble = "offline" | "refused" | "slow";
export class Stopped extends Error {
  readonly why: Trouble;
  constructor(why: Trouble) {
    super(why);
    this.why = why;
  }
}

export const addressOf = ({ base, query }: Address, file: string): string =>
  base + file + (query === "" ? "" : `?${query}`);

/** An answer that does not come is asked for again after half a second, one and two. */
const TRIES_AFTER_MS = [0, 500, 1000, 2000];
const PATIENCE_MS = 15_000;
const pause = (ms: number): Promise<void> => new Promise((ok) => setTimeout(ok, ms));
/** "lost": nothing came, or the edge had a fault of its own. Another try may bring it. */
async function attempt(address: string, left: AbortSignal): Promise<Response | "lost"> {
  try {
    const signal = AbortSignal.any([left, AbortSignal.timeout(PATIENCE_MS)]);
    const answer = await fetch(address, { signal, credentials: "omit" });
    return answer.status < 500 ? answer : "lost";
  } catch {
    left.throwIfAborted();
    return "lost";
  }
}
async function* attempts(address: string, left: AbortSignal): AsyncGenerator<Response | "lost"> {
  for (const ms of TRIES_AFTER_MS) yield pause(ms).then(() => attempt(address, left));
}
async function ask(address: string, left: AbortSignal): Promise<Response> {
  for await (const answer of attempts(address, left)) {
    if (answer === "lost") continue;
    if (!answer.ok) throw new Stopped("refused");
    return answer;
  }
  throw new Stopped(navigator.onLine ? "slow" : "offline");
}

/** The most that one page may take on a phone's own network (ruling 39). */
const MOBILE_WIDTH = 540;
interface Line {
  readonly saveData?: boolean;
  readonly type?: string;
}
const lineOf = (from: Navigator & { readonly connection?: Line }): Line => from.connection ?? {};
/** Bits a second, measured on what has come so far. Before that, a cheap phone on a slow network is the guess. */
export class Speed {
  private bits = 0;
  private seconds = 0;
  get now(): number {
    return this.seconds < 0.2 ? 900_000 : this.bits / this.seconds;
  }
  /** Old measurements fade, because a network changes on the way. */
  add(bytes: number, seconds: number): void {
    this.bits = this.bits / 2 + bytes * 8;
    this.seconds = this.seconds / 2 + seconds;
  }
}

/** One package at the edge: its lists, read once, and its files. */
export class Package {
  /** A renewed pass brings a new address for the same files. */
  at: Address;
  private readonly speed: Speed;
  private readonly left = new AbortController();
  private main: Promise<Main> | undefined;
  private readonly parts = new Map<string, Promise<Parts>>();
  private readonly starts = new Map<string, Promise<ArrayBuffer>>();

  constructor(at: Address, speed: Speed) {
    this.at = at;
    this.speed = speed;
  }

  /** Nobody watches it any more: what is on its way is given up. */
  leave(): void {
    this.left.abort();
  }
  get isLeft(): boolean {
    return this.left.signal.aborted;
  }
  private ask(file: string): Promise<Response> {
    return ask(addressOf(this.at, file), this.left.signal);
  }
  lists(): Promise<Main> {
    this.main ??= this.ask(this.at.file).then(async (answer) => readMain(await answer.text()));
    return this.main;
  }
  partsOf({ file }: Quality): Promise<Parts> {
    const known = this.parts.get(file);
    if (known) return known;
    const parts = this.ask(file).then(async (answer) => readParts(file, await answer.text()));
    this.parts.set(file, parts);
    return parts;
  }
  startOf(parts: Parts): Promise<ArrayBuffer> {
    const known = this.starts.get(parts.start);
    if (known) return known;
    const start = this.ask(parts.start).then((answer) => answer.arrayBuffer());
    this.starts.set(parts.start, start);
    return start;
  }
  /** The best quality that the line carries with something to spare and that the picture on this screen can show. */
  async best(shown: number): Promise<Quality> {
    const { qualities } = await this.lists();
    const { saveData = false, type } = lineOf(navigator);
    const most = saveData || type === "cellular" ? MOBILE_WIDTH : Infinity;
    const enough = qualities.find(({ width }) => width >= shown)?.width ?? Infinity;
    const [smallest] = qualities;
    const fits = qualities.filter(
      ({ width, rate }) => width <= Math.min(enough, most) && rate <= this.speed.now * 0.8,
    );
    const quality = fits.at(-1) ?? smallest;
    if (!quality) throw new Stopped("refused");
    return quality;
  }
  /** The address of one caption file: the first that its own list names, which holds the whole episode. */
  async textOf({ file }: { file: string }): Promise<string> {
    const list = await this.ask(file).then((answer) => answer.text());
    return addressOf(this.at, readParts(file, list).segments[0]?.file ?? file);
  }
  /** Hands on each piece of a segment as it comes, until `take` says that it wants no more. */
  async stream(
    file: string,
    take: (piece: Uint8Array<ArrayBuffer>) => Promise<boolean>,
  ): Promise<void> {
    const answer = await this.ask(file);
    const from = performance.now();
    const reader = answer.body?.getReader();
    const next = async (bytes: number, waited: number): Promise<void> => {
      const piece = await reader?.read();
      if (!piece?.value) {
        this.speed.add(bytes, (performance.now() - from - waited) / 1000);
        return;
      }
      const taken = performance.now();
      if (await take(piece.value))
        await next(bytes + piece.value.length, waited + performance.now() - taken);
      else await reader?.cancel();
    };
    await next(0, 0);
  }
}
