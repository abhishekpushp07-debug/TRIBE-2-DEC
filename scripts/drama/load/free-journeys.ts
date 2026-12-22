// VD-302.01, VD-302.02: a hundred viewers, each with a written journey through the five free episodes of a drama, against an
// edge. The world (load/free-viewer.ts) comes in as JSON, what the viewers met goes out as one line of JSON.
//   node scripts/drama/load/free-journeys.ts < world.json
import { json } from "node:stream/consumers";
import { addresses, isWorld, seen, Stream, type World } from "./free-viewer.ts";

/** "open 3" starts an episode, "swipe" the next one, "play 2" brings two segments and "end" the rest of the episode. */
const PLOTS = [
  "open 1, end, swipe, captions hi, end, swipe, seek 60, end, swipe, quality 720, end, swipe, end",
  "open 1, play 3, seek 80, end, swipe, play 2, quality 360, end, swipe, end, swipe, captions hi, end, swipe, end",
  "open 3, captions hi, end, swipe, quality 1080, end, swipe, seek 45, end, open 1, end, swipe, end",
  "open 5, seek 30, seek 10, end, open 4, end, open 3, quality 480, captions hi, end, open 2, end, open 1, end",
  "open 1, quality 1080, play 1, quality 720, play 1, quality 360, end, swipe, captions hi, end, swipe, seek 89, end, swipe, end, swipe, end",
  "open 2, play 5, seek 0, end, swipe, end, swipe, captions hi, quality 720, end, swipe, end, open 1, end",
  "open 1, seek 50, play 1, seek 20, play 1, seek 70, end, swipe, end, swipe, quality 480, end, swipe, end, swipe, captions hi, end",
  "open 4, end, swipe, end, open 1, captions hi, play 4, quality 1080, end, swipe, seek 12, end, swipe, end",
  "open 1, captions hi, end, swipe, captions hi, end, swipe, captions hi, end, swipe, seek 6, end, swipe, quality 540, end",
  "open 1, play 1, quality 360, seek 84, end, swipe, seek 84, end, swipe, seek 84, end, swipe, captions hi, end, swipe, end",
];

const met = { journeys: 0, ended: 0, plays: 0, plays_ended: 0, error_cards: 0 };
/** One viewer and the drama he opened. */
class Viewer {
  private readonly free: Awaited<ReturnType<typeof addresses>>;
  private number = 0;
  private stream: Stream | undefined;
  constructor(free: Viewer["free"]) {
    this.free = free;
  }
  private async open(number: number): Promise<void> {
    const play = this.free.get(number);
    if (!play) throw new Error(`episode ${number} has no address`);
    met.plays++;
    this.number = number;
    this.stream = await Stream.open(play);
  }
  async step(verb: string, value = ""): Promise<void> {
    if (verb === "open") return this.open(Number(value));
    if (verb === "swipe") return this.open(this.number + 1);
    if (!this.stream) throw new Error("a journey begins with an episode");
    switch (verb) {
      case "play":
        return this.stream.go(Number(value));
      case "seek":
        this.stream.seek(Number(value));
        return;
      case "quality":
        return this.stream.quality(value);
      case "captions":
        return this.stream.captions(value);
      case "end":
        await this.stream.go();
        met.plays_ended++;
        return;
      default:
        throw new Error(`no such step: ${verb}`);
    }
  }
}
async function walk(world: World, drama: string, plot: string): Promise<void> {
  const viewer = new Viewer(await addresses(world, drama));
  for (const step of plot.split(", ")) {
    const [verb = "", value] = step.split(" ");
    await viewer.step(verb, value);
  }
}

const world: unknown = await json(process.stdin);
if (!isWorld(world)) throw new Error("no world came in");
const JOURNEYS = 100;
const AT_ONCE = 10;
const all = [...world.dramas, ...world.grown];
const waiting = Array.from({ length: JOURNEYS }, (_, i) => ({
  drama: String(all[i % all.length]),
  plot: String(PLOTS[Math.floor(i / all.length) % PLOTS.length]),
}));
async function phone(on: World): Promise<void> {
  for (let next = waiting.pop(); next; next = waiting.pop()) {
    met.journeys++;
    try {
      await walk(on, next.drama, next.plot);
      met.ended++;
    } catch (error) {
      met.error_cards++;
      console.error(`an error card: ${error instanceof Error ? error.message : "error"}`);
    }
  }
}
await Promise.all(Array.from({ length: AT_ONCE }, () => phone(world)));
console.log(JSON.stringify({ ...met, files: seen.files }));
