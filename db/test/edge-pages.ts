// The edge in front of the public answers of the API, for tests: it keeps each one for as long as its cache-control says, serves
// an old one while it asks for the next, and never asks twice at a time. No purge reaches it: this is the slowest way to a change.
interface Copy {
  readonly text: string;
  readonly at: number;
  readonly fresh: number;
  readonly old: number;
}

const seconds = (header: string, name: string): number =>
  Number(new RegExp(`(?:^|\\W)${name}=(\\d+)`, "u").exec(header)?.[1] ?? 0) * 1000;

export class EdgeDouble {
  /** How often it asked the server. */
  asked = 0;
  private readonly server: string;
  private readonly copies = new Map<string, Copy>();
  private readonly refills = new Map<string, Promise<string>>();

  constructor(server: string) {
    this.server = server;
  }

  /** The answer a viewer gets for this path now. */
  async get(path: string): Promise<string> {
    const copy = this.copies.get(path);
    const age = copy ? Date.now() - copy.at : 0;
    if (copy && age < copy.fresh) return copy.text;
    const refill = this.refills.get(path) ?? this.refill(path);
    return copy && age < copy.fresh + copy.old ? copy.text : refill;
  }

  private refill(path: string): Promise<string> {
    const made = this.ask(path).finally(() => this.refills.delete(path));
    this.refills.set(path, made);
    return made;
  }

  private async ask(path: string): Promise<string> {
    this.asked += 1;
    const from = `10.9.${(this.asked >> 8) & 255}.${this.asked & 255}`;
    const at = Date.now();
    const answer = await fetch(this.server + path, { headers: { "x-forwarded-for": from } });
    const text = await answer.text();
    if (answer.status !== 200) throw new Error(`${answer.status} ${text}`);
    const kept = answer.headers.get("cache-control") ?? "";
    const [fresh, old] = [seconds(kept, "s-maxage"), seconds(kept, "stale-while-revalidate")];
    this.copies.set(path, { text, at, fresh, old });
    return text;
  }
}
