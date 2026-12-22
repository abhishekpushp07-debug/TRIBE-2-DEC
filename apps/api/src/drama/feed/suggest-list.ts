// VD-416 (plan 07): the lines of one language in memory, found by the start of any of their words.

export interface Line {
  kind: "drama" | "channel" | "word";
  text: string;
  /** Its text as the search compares it, by sound and by key (0043). */
  forms: string[];
  /** The dramas or channels behind it. */
  about: string[];
}
/** A form from the start of one of its words on, and its rank: every whole text stands before every rest of one. */
type Start = readonly [form: string, rank: number];

const startsOf = ({ forms }: Line, place: number, { length }: readonly Line[]): Start[] =>
  forms.flatMap((form) => {
    const words = form.split(" ");
    return words.map((_, n): Start => [words.slice(n).join(" "), n === 0 ? place : length + place]);
  });

export class Lines {
  readonly madeAt: string;
  private readonly lines: readonly Line[];
  private readonly starts: readonly Start[];

  constructor(madeAt: string, lines: readonly Line[]) {
    this.madeAt = madeAt;
    this.lines = lines;
    this.starts = lines.flatMap(startsOf).toSorted(([a], [b]) => (a < b ? -1 : Number(a > b)));
  }

  /** Lines that begin so, then those with a later word that does, each in the order of the list: the first `most`. */
  find(forms: readonly string[], most: number): Line[] {
    const ranks: number[] = [];
    for (const form of forms)
      for (let at = this.first(form); this.starts[at]?.[0].startsWith(form) === true; at += 1)
        ranks.push(this.starts[at]?.[1] ?? 0);
    const { length } = this.lines;
    const places = new Set(ranks.toSorted((a, b) => a - b).map((rank) => rank % length));
    return [...places].slice(0, most).flatMap((place) => this.lines[place] ?? []);
  }
  /** Where the starts from `form` on begin. */
  private first(form: string): number {
    let [low, high] = [0, this.starts.length];
    while (low < high) {
      const middle = (low + high) >>> 1;
      if ((this.starts[middle]?.[0] ?? "") < form) low = middle + 1;
      else high = middle;
    }
    return low;
  }
}
