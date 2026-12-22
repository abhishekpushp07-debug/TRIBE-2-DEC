// What a player asks of the edge for a free episode, as the load tools of VD-302 play it: the drama's page, the playlists and the
// files. It knows the edge and nothing else of ours. A file that does not come is an error; the viewer would see an error card.
interface Signed {
  base: string;
  query: string;
}
interface Play extends Signed {
  file: string;
}
export interface World {
  /** The address of the edge. */
  edge: string;
  /** Dramas that everybody may open, and UA16 dramas for the holder of the age pass. */
  dramas: string[];
  grown: string[];
  age_pass: Signed | null;
}
const WORLD = ["edge", "dramas", "grown", "age_pass"];
export const isWorld = (value: unknown): value is World =>
  value instanceof Object && WORLD.every((name) => name in value);

interface Card {
  number: number;
  play?: Play | null;
}
interface Page {
  age_step?: boolean;
  episodes: Card[];
}
const isPage = (value: unknown): value is Page =>
  value instanceof Object && "episodes" in value && Array.isArray(value.episodes);

/** Counts the files that came. */
export const seen = { files: 0 };
async function bring(address: string): Promise<string> {
  const answer = await fetch(address);
  const text = await answer.text();
  if (answer.status !== 200 || text === "") throw new Error(`${answer.status} instead of a file`);
  seen.files++;
  return text;
}
const below = ({ base, query }: Signed, path: string) =>
  bring(`${base}${path}${query === "" ? "" : `?${query}`}`);

async function pageOf(text: Promise<string>): Promise<Page> {
  const page: unknown = JSON.parse(await text);
  if (!isPage(page)) throw new Error("not a page");
  return page;
}
/** Where the free episodes of a drama play, by their numbers. A UA16 drama's page gives none, so the age pass is asked. */
export async function addresses(world: World, drama: string): Promise<Map<number, Play>> {
  const shared = await pageOf(bring(`${world.edge}/api/v1/public/dramas/${drama}`));
  const asks = shared.age_step === true && world.age_pass !== null;
  const page = asks ? await pageOf(below(world.age_pass, `dramas/${drama}/0`)) : shared;
  return new Map(page.episodes.flatMap(({ number, play }) => (play ? [[number, play]] : [])));
}

/** The lines of a playlist that name a file. */
const files = (playlist: string) =>
  playlist.split("\n").filter((line) => line !== "" && !line.startsWith("#"));
const named = (playlist: string, pattern: RegExp): string => {
  const found = pattern.exec(playlist)?.[1];
  if (found === undefined) throw new Error("the playlist does not name it");
  return found;
};

/** One episode in the player. */
export class Stream {
  private readonly play: Play;
  private readonly master: string;
  private folder = "";
  private segments: { path: string; until: number }[] = [];
  private at = 0;
  private constructor(play: Play, master: string) {
    this.play = play;
    this.master = master;
  }
  /** Starts with the quality the main playlist names first. */
  static async open(play: Play): Promise<Stream> {
    const stream = new Stream(play, await below(play, play.file));
    const [first = ""] = files(stream.master);
    await stream.take(first);
    return stream;
  }
  private async take(playlist: string): Promise<void> {
    this.folder = playlist.slice(0, playlist.lastIndexOf("/") + 1);
    const text = await below(this.play, playlist);
    await below(this.play, this.folder + named(text, /#EXT-X-MAP:URI="([^"]+)"/u));
    let until = 0;
    this.segments = [...text.matchAll(/#EXTINF:([\d.]+),[^\n]*\n([^\n#]+)/gu)].map((m) => {
      until += Number(m[1]);
      return { path: String(m[2]), until };
    });
    if (this.segments.length === 0) throw new Error("a playlist without a segment");
  }
  /** Plays on by this many segments, or to the end. */
  async go(count = Infinity): Promise<void> {
    for (const { path } of this.segments.slice(this.at, this.at + count))
      await below(this.play, this.folder + path);
    this.at = Math.min(this.segments.length, this.at + count);
  }
  /** Jumps to a second of the episode, forward or back. */
  seek(second: number): void {
    this.at = this.segments.findIndex(({ until }) => until > second);
    if (this.at < 0) throw new Error("behind the end");
  }
  /** Changes the quality and stays at the same place. */
  quality(width: string): Promise<void> {
    return this.take(named(this.master, new RegExp(`RESOLUTION=${width}x[^\n]*\n([^\n]+)`, "u")));
  }
  async captions(language: string): Promise<void> {
    const list = named(this.master, new RegExp(`LANGUAGE="${language}"[^\n]*URI="([^"]+)"`, "u"));
    const folder = list.slice(0, list.lastIndexOf("/") + 1);
    for (const path of files(await below(this.play, list))) await below(this.play, folder + path);
  }
}
