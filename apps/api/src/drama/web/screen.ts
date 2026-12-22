// VD-322.04 to .16: the page behind a share link, brought to life. Runs in the browser. Everything it says stands in texts.ts,
// everything that goes wrong ends in the one card, and nothing waits for ever.
import { grown, growUp, passOf } from "./access";
import { type Card, Cards, type Step } from "./cards";
import { Controls } from "./controls";
import { make, part, Words } from "./dom";
import { appHere, appLink, readLink } from "./links";
import type { Trouble } from "./loader";
import { canPlay, Player } from "./player";
import { type Address, type Episode, isTold, type Told } from "./told";

const PATIENCE_MS = 12_000;

class Screen {
  private readonly told: Told;
  private readonly words = new Words();
  private readonly cards = new Cards(this.words);
  private readonly link = readLink(location.href);
  private readonly video = part("video", HTMLVideoElement);
  private readonly start = part("start", HTMLAnchorElement);
  private readonly app = part("app", HTMLAnchorElement);
  private readonly waiting = part("wait", HTMLElement);
  private readonly player = new Player(this.video, (trouble) => {
    this.stopped(trouble);
  });
  private readonly controls = new Controls(this.video, this.words, () => {
    this.follow();
  });
  /** Addresses that the page itself may not hold, by episode number. */
  private opened = new Map<number, Address>();
  private readonly seen = new Set<number>();
  /** Where the viewer is: the number of the episode, and the second to go on at. */
  private at: number;
  private second: number;
  private patience = 0;

  constructor(told: Told) {
    this.told = told;
    this.at = told.at;
    this.second = this.link.second;
  }

  begin(): void {
    const other = part("other", HTMLButtonElement);
    other.hidden = false;
    other.addEventListener("click", () => {
      this.words.turn();
    });
    part("list", HTMLDetailsElement).open = matchMedia("(min-width: 900px)").matches;
    this.watchVideo();
    this.stand();
    if (!canPlay(this.video)) this.say({ reason: "old", steps: [this.reload] });
    else if (this.isFree(this.at)) this.wake();
    else this.shut();
  }

  private readonly reload: Step = {
    word: "reload",
    act: () => {
      location.reload();
    },
  };
  private readonly resume = (): void => {
    this.play();
  };

  private isFree(number: number): boolean {
    return number <= this.told.free;
  }
  private get episode(): Episode | undefined {
    return this.told.episodes.find(({ number }) => number === this.at);
  }
  private get next(): Episode | undefined {
    return this.told.episodes.find(({ number }) => number > this.at);
  }
  private addressOf(episode: Episode | undefined): Address | null {
    return episode?.play ?? this.opened.get(episode?.number ?? 0) ?? null;
  }

  /** Makes the play sign work, and fetches what a tap will need: after the page itself has come, so that it slows nothing. */
  private wake(): void {
    this.start.setAttribute("role", "button");
    const go = (event: Event) => {
      event.preventDefault();
      this.play();
    };
    this.start.addEventListener("click", go);
    this.start.addEventListener("keydown", (event) => {
      if (event.key === " ") go(event);
    });
    const prepare = () => {
      this.prepare(this.episode);
    };
    if (document.readyState === "complete") prepare();
    else addEventListener("load", prepare, { once: true });
  }
  /** What fails here is asked for again by the tap, which then says what is wrong. */
  private prepare(episode: Episode | undefined): void {
    const known = this.told.age && this.opened.size === 0 ? grown().then(this.unlock) : null;
    Promise.resolve(known)
      .then(() => {
        const address = this.addressOf(episode);
        return address && this.player.prepare(address);
      })
      .catch(() => {
        this.waiting.hidden = true;
      });
  }
  private readonly unlock = async (headers: Record<string, string> | null): Promise<void> => {
    const opened = headers && (await passOf(this.told.drama, headers));
    if (opened instanceof Map) this.opened = opened;
  };

  private go(number: number): void {
    this.at = number;
    this.second = 0;
    this.stand();
    this.play();
  }
  private follow(): void {
    this.seen.add(this.at);
    const { next } = this;
    if (next) this.go(next.number);
    else this.say({ reason: "over", steps: [{ word: "front", go: "/" }] });
  }
  private play(): void {
    const address = this.addressOf(this.episode);
    if (address) this.show(address);
    else if (this.told.age && this.isFree(this.at)) this.askAge();
    else this.shut();
  }
  private show(address: Address): void {
    this.cards.close();
    this.start.hidden = true;
    this.wait();
    this.controls.show(this.next !== undefined);
    this.player.open(address, this.second).catch((error: unknown) => {
      this.unplayed(error);
    });
  }

  /** The page names the episode it is at, and so does the address, for whoever sends it on or loads it again. */
  private stand(): void {
    const { episode } = this;
    const number = make("span", "", { "data-say": "episode", "data-n": String(this.at) });
    const title = episode?.title ?? "";
    part("line", HTMLElement).replaceChildren(number, title === "" ? "" : ` · ${title}`);
    this.start.dataset.n = String(this.at);
    this.words.write(document.body);
    for (const row of document.querySelectorAll<HTMLElement>("[data-number]"))
      row.setAttribute("aria-current", row.dataset.number === String(this.at) ? "page" : "false");
    if (episode && this.at !== this.told.at) history.replaceState(null, "", `/s/${episode.code}`);
    this.toApp();
  }
  private toApp(): void {
    const app = appHere(this.told.app);
    if (app === null || !this.episode) return;
    const { code } = this.episode;
    this.app.href = appLink(app, { code, second: Math.floor(this.second), id: this.link.id });
    this.app.hidden = false;
  }

  private watchVideo(): void {
    const { video } = this;
    video.addEventListener("playing", () => {
      this.arrived();
      video.classList.add("on");
      this.prepare(this.next);
    });
    video.addEventListener("waiting", () => {
      this.wait();
    });
    video.addEventListener("timeupdate", () => {
      if (video.seeking || video.readyState === 0) return;
      this.second = video.currentTime;
      this.toApp();
    });
    video.addEventListener("ended", () => {
      this.follow();
    });
    video.addEventListener("error", () => {
      this.stopped("refused");
    });
    addEventListener("online", () => {
      if (this.start.hidden && video.paused) this.play();
    });
  }
  private wait(): void {
    clearTimeout(this.patience);
    this.waiting.hidden = false;
    this.patience = window.setTimeout(() => {
      this.stopped(navigator.onLine ? "slow" : "offline");
    }, PATIENCE_MS);
  }
  private arrived(): void {
    clearTimeout(this.patience);
    this.waiting.hidden = true;
  }

  private say(card: Card): void {
    this.arrived();
    this.start.hidden = true;
    this.cards.show(card);
  }
  private stopped(trouble: Trouble): void {
    this.player.close();
    this.video.pause();
    const again: Step = { word: "again", act: this.resume };
    this.say({ reason: trouble, steps: [trouble === "refused" ? this.reload : again] });
  }
  private unplayed(error: unknown): void {
    const name = error instanceof DOMException ? error.name : "";
    if (name === "NotAllowedError")
      this.say({ reason: "silent", steps: [{ word: "loud", act: this.resume }] });
    else if (name !== "AbortError") this.stopped("refused");
  }

  /** Behind the lock: into the app where it runs, sign-in where it does not, and the free ones by name. */
  private shut(): void {
    this.player.close();
    this.video.pause();
    this.controls.hide();
    const app = appHere(this.told.app);
    const free = this.told.episodes.filter(
      ({ number }) => this.isFree(number) && !this.seen.has(number),
    );
    const step: Step =
      app === null ? { word: "signIn", act: this.resume } : { word: "app", go: this.app.href };
    this.say({ reason: "locked", n: this.at, steps: [step], free });
  }
  private askAge(): void {
    const yes = () => {
      this.wait();
      growUp()
        .then(this.unlock)
        .then(() => {
          if (this.opened.size > 0) this.play();
          else this.stopped("refused");
        })
        .catch(() => {
          this.stopped(navigator.onLine ? "slow" : "offline");
        });
    };
    this.say({
      reason: "age",
      steps: [
        { word: "ageYes", act: yes },
        { word: "ageNo", go: "/" },
      ],
    });
  }
}

const told: unknown = JSON.parse(part("told", HTMLScriptElement).text);
if (isTold(told)) new Screen(told).begin();
