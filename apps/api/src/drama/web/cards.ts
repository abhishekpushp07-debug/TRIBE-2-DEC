// VD-322.07 and .11: the one card of the page. Whatever goes wrong ends here: one line that says what happened, and one next
// step. Runs in the browser.
import { make, part, type Words } from "./dom";
import type { Word } from "./texts";
import type { Episode } from "./told";

/** A step leads somewhere or does something. */
export type Step = { word: Word; go: string } | { word: Word; act: () => void };
export interface Card {
  reason: Word;
  n?: number;
  /** The first is the one we would take. */
  steps: readonly Step[];
  /** Free episodes that are left, by name. */
  free?: readonly Episode[];
  /** Fields or words of their own, between the reason and the steps. */
  inside?: readonly HTMLElement[];
}

export class Cards {
  private readonly at = part("card", HTMLElement);
  private readonly words: Words;
  constructor(words: Words) {
    this.words = words;
  }

  close(): void {
    this.at.hidden = true;
  }
  show({ reason, n, steps, free = [], inside = [] }: Card): void {
    const marks = { id: "reason", "data-say": reason, "data-n": String(n ?? "") };
    const row = make(
      "div",
      steps.map((step, i) => this.button(step, i === 0)),
      { class: "row" },
    );
    this.at.replaceChildren(make("h2", "", marks), ...inside, row, ...this.freeOnes(free));
    this.words.write(this.at);
    this.at.hidden = false;
    this.at.focus();
  }
  private button(step: Step, first: boolean): HTMLElement {
    const marks = { class: first ? "pill main" : "pill", "data-say": step.word };
    if ("go" in step) return make("a", "", { ...marks, href: step.go });
    const button = make("button", "", { ...marks, type: "button" });
    button.addEventListener("click", step.act);
    return button;
  }
  private freeOnes(free: readonly Episode[]): HTMLElement[] {
    if (free.length === 0) return [];
    const links = free.map(({ number, title, code }) =>
      make("a", `${number}`, { class: "pill", href: `/s/${code}`, title }),
    );
    return [
      make("p", "", { "data-say": "freeOnes", class: "muted" }),
      make("div", links, { class: "row" }),
    ];
  }
}
