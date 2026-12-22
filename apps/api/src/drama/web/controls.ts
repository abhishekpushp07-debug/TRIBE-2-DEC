// VD-322.10 and .16: the buttons under the picture, and the finger that swipes to the next episode. Runs in the browser. They are
// the browser's own buttons and slider, so keys and a screen reader know them.
import { part, type Words } from "./dom";

/** Pixels of a swipe that means it. */
const SWIPE = 60;
const clock = (seconds: number): string =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

export class Controls {
  private readonly bar = part("bar", HTMLElement);
  private readonly toggle = part("toggle", HTMLButtonElement);
  private readonly seek = part("seek", HTMLInputElement);
  private readonly captions = part("captions", HTMLButtonElement);
  private readonly next = part("next", HTMLButtonElement);
  private readonly video: HTMLVideoElement;
  private readonly words: Words;
  private on = false;

  constructor(video: HTMLVideoElement, words: Words, follow: () => void) {
    this.video = video;
    this.words = words;
    this.next.addEventListener("click", follow);
    this.toggle.addEventListener("click", () => {
      this.turn();
    });
    video.addEventListener("click", () => {
      this.turn();
    });
    this.captions.addEventListener("click", () => {
      this.on = !this.on;
      this.caption();
    });
    this.seek.addEventListener("input", () => {
      video.currentTime = Number(this.seek.value);
    });
    for (const name of ["play", "pause"])
      video.addEventListener(name, () => {
        this.name();
      });
    for (const name of ["timeupdate", "durationchange"])
      video.addEventListener(name, () => {
        this.tell();
      });
    video.textTracks.addEventListener("addtrack", () => {
      this.caption();
    });
    this.watchFinger(follow);
  }

  show(hasNext: boolean): void {
    this.bar.hidden = false;
    this.next.disabled = !hasNext;
  }
  hide(): void {
    this.bar.hidden = true;
  }

  private turn(): void {
    if (this.video.paused) void this.video.play();
    else this.video.pause();
  }
  private name(): void {
    this.toggle.dataset.name = this.video.paused ? "resume" : "pause";
    this.words.write(this.bar);
  }
  private tell(): void {
    const { currentTime, duration } = this.video;
    if (!Number.isFinite(duration)) return;
    this.seek.max = String(Math.floor(duration));
    this.seek.value = String(Math.floor(currentTime));
    this.seek.setAttribute("aria-valuetext", `${clock(currentTime)} / ${clock(duration)}`);
  }
  /** Shows one track or none: that of the viewer's language, or else the first. */
  private caption(): void {
    const tracks = [...this.video.textTracks];
    const own = tracks.find(({ language }) => language === this.words.language) ?? tracks[0];
    for (const track of tracks) track.mode = this.on && track === own ? "showing" : "disabled";
    this.captions.hidden = tracks.length === 0;
    this.captions.setAttribute("aria-pressed", String(this.on));
  }
  private watchFinger(follow: () => void): void {
    const stage = part("stage", HTMLElement);
    let from = 0;
    stage.addEventListener(
      "touchstart",
      ({ touches }) => {
        from = touches[0]?.clientY ?? 0;
      },
      { passive: true },
    );
    stage.addEventListener("touchend", ({ changedTouches }) => {
      const to = changedTouches[0]?.clientY ?? from;
      if (from - to > SWIPE && !this.bar.hidden) follow();
    });
  }
}
