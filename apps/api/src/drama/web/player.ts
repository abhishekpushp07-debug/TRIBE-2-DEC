// VD-322.01, .06 and .16: our own small player. One video element for the whole visit, because the tap that allowed its sound
// counts for that element. Where the browser takes segments we hand them over; an older iPhone gets the playlist itself, whose
// address keeps its token in the path. Runs in the browser.
import { addressOf, Package, Speed, Stopped, type Trouble } from "./loader";
import type { Parts, Quality } from "./playlist";
import type { Address } from "./told";

const HLS = "application/vnd.apple.mpegurl";
/** Seconds that are loaded ahead, and kept behind for a step back. */
const AHEAD = 24;
const BEHIND = 20;
const LOOK_AGAIN_MS = 400;
const wait = (ms: number): Promise<void> => new Promise((ok) => setTimeout(ok, ms));

type Source = typeof MediaSource;
/** Safari has it under another name on phones. */
const sourceOf = (from: {
  MediaSource?: Source;
  ManagedMediaSource?: Source;
}): Source | undefined => from.ManagedMediaSource ?? from.MediaSource;
export const canPlay = (video: HTMLVideoElement): boolean =>
  sourceOf(window) !== undefined || video.canPlayType(HLS) !== "";

/** Waits for one event, or for the error that comes in its place. */
function event(from: EventTarget, name: string): Promise<void> {
  return new Promise((ok, failed) => {
    const heard = new AbortController();
    const on = (type: string, act: () => void) => {
      const once = () => {
        heard.abort();
        act();
      };
      from.addEventListener(type, once, { signal: heard.signal });
    };
    on(name, ok);
    on("error", () => {
      failed(new Stopped("refused"));
    });
  });
}

/** One episode, handed to the browser segment by segment. */
class Feed {
  readonly files: Package;
  private readonly video: HTMLVideoElement;
  private readonly source: MediaSource;
  private buffer: SourceBuffer | undefined;
  private quality: Quality | undefined;
  /** The seconds that this walk through the segments has loaded or is loading. A jump out of them begins another walk. */
  private span = { from: 0, to: 0 };
  private walk = 0;

  constructor(video: HTMLVideoElement, source: MediaSource, files: Package) {
    this.video = video;
    this.source = source;
    this.files = files;
  }

  async open(second: number): Promise<void> {
    const address = URL.createObjectURL(this.source);
    this.video.disableRemotePlayback = true; // the phone's form of a media source asks for this
    this.video.src = address;
    await event(this.source, "sourceopen");
    URL.revokeObjectURL(address);
    const quality = await this.files.best(shown(this.video));
    const { segments } = await this.files.partsOf(quality);
    if (this.files.isLeft) return;
    this.source.duration = segments.at(-1)?.to ?? 0;
    this.buffer = this.source.addSourceBuffer(`video/mp4; codecs="${quality.codecs}"`);
    this.video.currentTime = second;
    await this.from(second, segments);
  }

  /** The viewer moved to a second: loads from there, unless it is here or on its way. */
  async jump(second: number): Promise<void> {
    if (!this.buffer || (second >= this.span.from && second < this.span.to)) return;
    this.walk += 1;
    if (this.source.readyState === "open") this.buffer.abort();
    const { segments } = await this.files.partsOf(await this.files.best(shown(this.video)));
    await this.from(second, segments);
  }
  private async from(second: number, segments: Parts["segments"]): Promise<void> {
    this.walk += 1;
    this.quality = undefined;
    const found = segments.findIndex(({ to }) => second < to);
    const first = found === -1 ? segments.length - 1 : found;
    const from = segments[first]?.from ?? 0;
    this.span = { from, to: from };
    await this.step(first, this.walk);
  }
  private isOn(walk: number): boolean {
    return walk === this.walk && !this.files.isLeft;
  }
  private async step(i: number, walk: number): Promise<void> {
    await this.room(walk);
    if (!this.isOn(walk)) return;
    const quality = await this.files.best(shown(this.video));
    const parts = await this.files.partsOf(quality);
    if (!this.isOn(walk)) return;
    const segment = parts.segments[i];
    if (!segment) {
      this.source.endOfStream();
      return;
    }
    this.span.to = segment.to;
    if (quality !== this.quality) await this.append(await this.files.startOf(parts), walk);
    this.quality = quality;
    await this.files.stream(segment.file, (piece) => this.append(piece, walk));
    if (this.isOn(walk)) await this.step(i + 1, walk);
  }
  /** False when the viewer has moved on meanwhile. */
  private async append(bytes: BufferSource, walk: number): Promise<boolean> {
    if (!this.buffer || !this.isOn(walk)) return false;
    const done = event(this.buffer, "updateend");
    this.buffer.appendBuffer(bytes);
    await done;
    return this.isOn(walk);
  }
  /** Returns when less than AHEAD seconds wait to be seen, and lets go of what was seen long ago. */
  private async room(walk: number): Promise<void> {
    const { currentTime } = this.video;
    if (!this.isOn(walk) || this.span.to - currentTime < AHEAD) return;
    const { buffered } = this.video;
    if (this.buffer && buffered.length > 0 && buffered.start(0) < currentTime - 2 * BEHIND) {
      const done = event(this.buffer, "updateend");
      this.buffer.remove(0, currentTime - BEHIND);
      await done;
    }
    await wait(LOOK_AGAIN_MS);
    await this.room(walk);
  }
}

/** Lines of picture that this screen can show. */
const shown = (video: HTMLVideoElement): number => video.clientWidth * devicePixelRatio;

export class Player {
  private readonly video: HTMLVideoElement;
  private readonly told: (trouble: Trouble) => void;
  private readonly speed = new Speed();
  private feed: Feed | undefined;
  /** What comes next: its lists and start file are here before the tap. */
  private ready: Package | undefined;

  constructor(video: HTMLVideoElement, told: (trouble: Trouble) => void) {
    this.video = video;
    this.told = told;
    video.addEventListener("seeking", () => {
      this.watch(this.feed, (feed) => feed.jump(video.currentTime));
    });
  }

  private watch(feed: Feed | undefined, work: (feed: Feed) => Promise<void>): void {
    if (!feed) return;
    work(feed).catch((error: unknown) => {
      if (!feed.files.isLeft) this.told(error instanceof Stopped ? error.why : "refused");
    });
  }

  /** Fetches the lists and the start file: a few kilobytes, and none of them picture or sound. */
  async prepare(at: Address): Promise<void> {
    if (sourceOf(window) === undefined || this.ready?.at.base === at.base) return;
    const files = new Package(at, this.speed);
    this.ready = files;
    await files.startOf(await files.partsOf(await files.best(shown(this.video))));
  }

  /** Call it inside the tap: the browser lets sound begin only there. */
  open(at: Address, second: number): Promise<void> {
    this.close();
    const Media = sourceOf(window);
    if (Media === undefined) {
      this.video.src = addressOf(at, at.file);
      this.video.currentTime = second;
    } else {
      const files = this.ready?.at.base === at.base ? this.ready : new Package(at, this.speed);
      this.ready = undefined;
      this.feed = new Feed(this.video, new Media(), files);
      this.watch(this.feed, (feed) => feed.open(second));
      this.watch(this.feed, (feed) => this.addCaptions(feed.files));
    }
    return this.video.play();
  }
  /** A renewed pass: the files that are still to come are asked for with it. */
  move(at: Address): void {
    if (this.feed) this.feed.files.at = at;
  }
  close(): void {
    this.feed?.files.leave();
    this.feed = undefined;
    for (const track of this.video.querySelectorAll("track")) track.remove();
  }

  private async addCaptions(files: Package): Promise<void> {
    const { captions } = await files.lists();
    const texts = await Promise.all(captions.map((one) => files.textOf(one)));
    if (files.isLeft) return;
    for (const [i, { language }] of captions.entries()) {
      const track = document.createElement("track");
      track.kind = "captions";
      track.srclang = language;
      track.src = texts[i] ?? "";
      this.video.append(track);
    }
  }
}
