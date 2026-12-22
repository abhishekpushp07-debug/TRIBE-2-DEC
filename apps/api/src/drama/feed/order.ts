// VD-405, VD-110.15 (plan 07): the personal order. It deals places of the shared lists to one viewer, so his answer holds numbers and no
// card. Pure: the same lists and the same taste give the same order.
import { type Card, type Deck, type Pile, type Spot, type Taste, pilesOf } from "./decks";

export type { Card, Deck, Taste } from "./decks";

const MOST = 200;
/** The first screen: it comes from few pages, so that home is not twenty downloads. */
const FIRST = 20;
const PAGES = 5;

/** What stands on the screen so far, and what may stand next. Worked out once for each card put, and asked for many. */
class Hand {
  readonly places: number[] = [];
  readonly taken = new Set<string>();
  private readonly cards: Card[] = [];
  private readonly mixed: boolean;
  private crowded = new Set<string>();
  private genres = new Set<string>();
  private wanted = 0;
  /** `mixed`: any 20 in a row show 4 genres or more. */
  constructor(mixed: boolean) {
    this.mixed = mixed;
  }

  put({ card, place }: Spot): void {
    this.cards.push(card);
    this.places.push(place);
    this.taken.add(card.id);
    const near = this.cards.slice(-9).map((one) => one.channel);
    this.crowded = new Set(near.filter((channel, i) => near.indexOf(channel) !== i));
    if (!this.mixed) return;
    const last = this.cards.slice(-19);
    this.genres = new Set(last.flatMap((one) => one.genres));
    this.wanted = 4 - (19 - last.length);
  }

  /** At most 2 of any 10 in a row from one channel. */
  apart({ id, channel }: Card): boolean {
    return !this.taken.has(id) && !this.crowded.has(channel);
  }

  /** Whether 4 genres in 20 can still be reached with this card next. */
  mixes({ genres }: Card): boolean {
    if (this.genres.size >= this.wanted) return true;
    return this.genres.size + genres.filter((one) => !this.genres.has(one)).length >= this.wanted;
  }
}

/** The pile whose turn it is comes first: each gains its share a turn and pays one for a card. */
function turn(piles: readonly Pile[]): Pile[] {
  for (const pile of piles) pile.credit += pile.share;
  return piles.toSorted((a, b) => b.credit - a.credit);
}
type Rule = (spot: Spot) => boolean;
/** Puts the first card any pile has under this rule; answers where it came from. */
function deal(hand: Hand, piles: readonly Pile[], rule: Rule): Spot | undefined {
  for (const pile of piles) {
    const spot = pile.spots.find((one) => hand.apart(one.card) && rule(one));
    if (!spot) continue;
    pile.credit -= 1;
    hand.put(spot);
    return spot;
  }
  return undefined;
}

/** The first 20: each pile gives from the page it opens; when those run out others are opened, up to 5 in all. */
function open(hand: Hand, piles: readonly Pile[]): void {
  const first = piles.slice(0, PAGES);
  const pages = new Set(first.map((pile) => pile.opens));
  const good: Rule = ({ card, late }) => !late && hand.mixes(card);
  while (hand.places.length < FIRST) {
    const next = turn(first);
    if (deal(hand, next, (spot) => pages.has(spot.page) && good(spot))) continue;
    const more = pages.size < PAGES ? deal(hand, next, good) : undefined;
    if (more) pages.add(more.page);
    else if (!deal(hand, next, ({ page }) => pages.has(page))) return;
  }
}
function fill(hand: Hand, piles: readonly Pile[]): void {
  while (hand.places.length < MOST) {
    const next = turn(piles);
    if (deal(hand, next, ({ card }) => hand.mixes(card))) continue;
    // A catalogue too small for four genres still gets its order; one channel never fills a screen.
    if (!deal(hand, next, () => true)) return;
  }
}

/** Whether a language has fewer dramas than the first screen has places. */
const small = ({ lists }: Deck): boolean =>
  (lists.find(({ genre }) => genre === "")?.cards ?? []).filter((card) => card !== null).length <
  FIRST;

export interface Order {
  /** The lists the places point into. `filled`: its cards fill up after the few of the first language. */
  readonly lists: readonly { language: string; genre: string; version: number; filled: boolean }[];
  /** A thousand times the number of the list, and the place in it from 0. */
  readonly places: readonly number[];
}
/** The first deck is the viewer's main language. */
export function order(decks: readonly Deck[], taste: Taste): Order {
  const { lists, piles, seen } = pilesOf(decks, taste);
  const hand = new Hand(taste.genres.length === 0);
  const [few] = decks.slice(0, 1).filter(small);
  if (few) {
    // All it has comes first, from its one list of every genre; then the next chosen language fills the screen.
    fill(hand, pilesOf([few], { ...taste, genres: [], liked: new Map() }).piles);
    open(hand, pilesOf(decks.slice(0, 2), taste).piles);
  } else open(hand, piles);
  fill(hand, piles);
  // What was seen comes back only when nothing else is left.
  const left = piles.some(({ spots }) => spots.some(({ card }) => !hand.taken.has(card.id)));
  if (!left) fill(hand, [seen]);
  const filled = (language: string) => few !== undefined && language !== few.language;
  return {
    lists: lists.map((list) => ({ ...list, filled: filled(list.language) })),
    places: hand.places,
  };
}
