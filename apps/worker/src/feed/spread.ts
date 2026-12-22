// VD-401.09 (plan 07): the order of a list. Dramas come in their rank; a channel that already holds 2 of the last 9 places
// waits until it fits, so no channel holds more than 2 of any 10.
export interface Candidate {
  readonly id: string;
  readonly channel_id: string;
}
/** The length of a list: 50 pages of 20. The table allows no more. */
export const PLACES = 1_000;
const WINDOW = 9;
const SHARE = 2;

export class Spread {
  private readonly placed: Candidate[] = [];
  private readonly waiting: Candidate[] = [];
  private readonly places: number;

  constructor(places: number) {
    this.places = places;
  }

  full(): boolean {
    return this.placed.length >= this.places;
  }

  /** Takes the next best drama. When a whole list's worth of others already waits, one more that must wait is let go. */
  offer(row: Candidate): void {
    if (this.full() || (this.waiting.length >= this.places && !this.fits(row))) return;
    this.waiting.push(row);
    for (let next = this.fitting(); next >= 0 && !this.full(); next = this.fitting())
      this.placed.push(...this.waiting.splice(next, 1));
  }

  /** The finished list. When only channels that have had their share are left, they stand at the end: nothing is lost. */
  ids(): string[] {
    return [...this.placed, ...this.waiting].slice(0, this.places).map((row) => row.id);
  }

  private fits(row: Candidate): boolean {
    const near = this.placed.slice(-WINDOW);
    return near.filter((other) => other.channel_id === row.channel_id).length < SHARE;
  }

  private fitting(): number {
    return this.waiting.findIndex((row) => this.fits(row));
  }
}
