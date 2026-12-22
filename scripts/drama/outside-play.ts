// VD-913.09: the watcher's own try. It asks our public page for the address of an episode, as a phone does, and loads the first piece
// of its video from the video supplier. When our API gives no address, it tries the last one it knew: those are good for days.
import { posix } from "node:path";
import type {
  GetPublicChannelDramaCoverPlay as Address,
  ListPublicEpisodesAnswer,
} from "../../packages/contracts/src/client.gen.ts";

export interface Played {
  at: string;
  /** Our API gave the address. */
  api: boolean;
  /** The first piece of the video came. */
  video: boolean;
  /** How long both took together. */
  ms: number;
}
const LONGEST_MS = 10_000;

async function load(url: string): Promise<string> {
  const answer = await fetch(url, { signal: AbortSignal.timeout(LONGEST_MS) });
  const said = await answer.text();
  if (!answer.ok) throw new Error(`answered ${answer.status}`);
  return said;
}
const isList = (said: unknown): said is ListPublicEpisodesAnswer =>
  said instanceof Object && "episodes" in said && Array.isArray(said.episodes);
async function addressFrom(page: string): Promise<Address | null> {
  const said: unknown = JSON.parse(await load(page));
  return isList(said) ? (said.episodes[0]?.play ?? null) : null;
}
/** The first file that a list names: a smaller list, or a piece of the video. */
function firstOf(list: string): string {
  const lines = list.split("\n").map((line) => line.trim());
  const first = lines.find((line) => line !== "" && !line.startsWith("#"));
  if (first === undefined) throw new Error("an empty list");
  return first;
}
async function begins({ base, file, query }: Address): Promise<true> {
  const get = (name: string) => load(`${base}${name}${query === "" ? "" : `?${query}`}`);
  const list = firstOf(await get(file));
  await get(posix.join(posix.dirname(list), firstOf(await get(list))));
  return true;
}

/** What came of it, or nothing; why it failed goes to the watcher's log. */
async function tried<T>(what: string, work: Promise<T>): Promise<T | null> {
  const [end] = await Promise.allSettled([work]);
  if (end.status === "fulfilled") return end.value;
  console.log(JSON.stringify({ msg: "outside_play_failed", what, why: String(end.reason) }));
  return null;
}

/** `page` is the public list of episodes of one drama. */
function outsidePlayer(page: string): () => Promise<Played> {
  const known: { address: Address | null } = { address: null };
  return async () => {
    const start = Date.now();
    const fresh = await tried("address", addressFrom(page));
    known.address = fresh ?? known.address;
    const came = known.address === null ? null : await tried("video", begins(known.address));
    const at = new Date(start).toISOString();
    return { at, api: fresh !== null, video: came !== null, ms: Date.now() - start };
  };
}
/** Tries now and again and again, and says each time what came of it. Answers the function that ends it. */
export function keepTrying(
  page: string,
  everyMs: number,
  say: (played: Played) => void,
): () => void {
  const play = outsidePlayer(page);
  const tryIt = () => void play().then(say);
  tryIt();
  const timer = setInterval(tryIt, everyMs);
  return () => {
    clearInterval(timer);
  };
}
