// VD-405, VD-407.09, VD-422.01 (plan 07): from which shared lists a viewer's order is dealt, and how much from each.

export interface Card {
  readonly id: string;
  readonly channel: string;
  readonly genres: readonly string[];
}
/** The feed lists of one language: the genre "" is every genre. A place whose drama is not shown any more is null. */
export interface Deck {
  readonly language: string;
  readonly lists: readonly {
    readonly genre: string;
    readonly version: number;
    readonly cards: readonly (Card | null)[];
  }[];
}
export interface Taste {
  /** Chosen by hand. */
  readonly languages: readonly string[];
  readonly genres: readonly string[];
  /** Dramas and channels. */
  readonly hidden: ReadonlySet<string>;
  /** "hi romance": how many of that kind were hidden. */
  readonly lowered: ReadonlyMap<string, number>;
  /** Dramas, the longest unseen first. */
  readonly seen: readonly string[];
  /** Finished once, and with a new episode since. */
  readonly returned: readonly string[];
  /** Genres by what the viewer did. Empty without his yes. */
  readonly liked: ReadonlyMap<string, number>;
  /** Channels. */
  readonly followed: ReadonlySet<string>;
}

export interface Spot {
  readonly card: Card;
  readonly place: number;
  readonly page: number;
  /** One of a kind the viewer wants less of: only when nothing else is there. */
  readonly late: boolean;
}
export interface Pile {
  readonly spots: readonly Spot[];
  readonly share: number;
  /** The page this pile gives the first screen. */
  readonly opens: number;
  credit: number;
}

/** 16 of 20 places follow what was chosen; what was only watched steers half. */
const CHOSEN = 0.8;
const WATCHED = 0.5;
const CLOSE = 0.15;
/** Three hides of a kind leave 4 of 10 of it. */
const LOWER = [1, 0.85, 0.65, 0.4];
const PAGE = 20;

const pageOf = (place: number) => Math.floor(place / PAGE);
/** The first page with enough on it, or the fullest. */
function opening(spots: readonly Spot[], enough: number): number {
  const count = new Map<number, number>();
  for (const { page } of spots) count.set(page, (count.get(page) ?? 0) + 1);
  const pages = [...count];
  const good = pages.find(([, n]) => n >= enough) ?? pages.toSorted((a, b) => b[1] - a[1])[0];
  return good?.[0] ?? -1;
}
const pile = (spots: readonly Spot[], share: number, enough = 8): Pile => ({
  spots,
  share,
  opens: opening(spots, enough),
  credit: 0,
});

type Lowered = (language: string, genre: string) => number;
const lowering =
  ({ lowered }: Taste): Lowered =>
  (language, genre) =>
    LOWER[Math.min(3, lowered.get(`${language} ${genre}`) ?? 0)] ?? 1;

/** Lets only so many cards of a lowered kind keep their place; the others go behind everything else of the pile. */
function thin(spots: readonly Spot[], factor: (genre: string) => number): Spot[] {
  if (spots.every(({ card }) => card.genres.every((genre) => factor(genre) === 1)))
    return [...spots];
  const [kept, later]: [Spot[], Spot[]] = [[], []];
  const credit = new Map<string, number>();
  for (const spot of spots) {
    const worst = spot.card.genres.toSorted((a, b) => factor(a) - factor(b))[0] ?? "";
    const now = (credit.get(worst) ?? 0) + factor(worst);
    credit.set(worst, now >= 1 ? now - 1 : now);
    if (now >= 1) kept.push(spot);
    else later.push({ ...spot, late: true });
  }
  return [...kept, ...later];
}

interface Source {
  readonly language: string;
  readonly genre: string;
  readonly version: number;
  readonly spots: readonly Spot[];
}
/** The general list of each language, and the lists of the genres this viewer wants. */
function sourcesOf(decks: readonly Deck[], taste: Taste): Source[] {
  const { hidden } = taste;
  const all = decks.flatMap(({ language, lists }) =>
    lists
      .filter(({ genre }) => genre === "" || wish(taste, genre) > 0)
      .map((list) => ({ language, ...list })),
  );
  return all.map(({ cards, ...list }, n) => ({
    ...list,
    spots: cards.flatMap((card, i) => {
      if (card === null || hidden.has(card.id) || hidden.has(card.channel)) return [];
      const place = n * 1000 + i;
      return [{ card, place, page: pageOf(place), late: false }];
    }),
  }));
}

/** How much a viewer wants a genre: a chosen one counts one, and all he watched together count one. */
function wish({ genres, liked }: Taste, genre: string): number {
  const all = [...liked.values()].reduce((sum, one) => sum + one, 0);
  const watched = all > 0 ? (liked.get(genre) ?? 0) / all : 0;
  return (genres.includes(genre) ? 1 : 0) + watched;
}
/** One pile for each wished genre in each language, the most wished first. */
function wished(sources: readonly Source[], taste: Taste, lower: Lowered): Pile[] {
  const wants = sources
    .map(({ language, genre, spots }) => {
      const own = lower(language, genre);
      const others = thin(spots, (one) => (one === genre ? 1 : lower(language, one)));
      return { spots: others, want: genre === "" ? 0 : wish(taste, genre) * own };
    })
    .filter(({ want, spots }) => want > 0 && spots.length > 0)
    .toSorted((a, b) => b.want - a.want);
  const all = wants.reduce((sum, { want }) => sum + want, 0);
  const share = taste.genres.length > 0 ? CHOSEN : WATCHED;
  return wants.map(({ spots, want }) => pile(spots, (share * want) / all));
}

interface Piles {
  readonly lists: readonly { language: string; genre: string; version: number }[];
  /** In the order in which they may open a page for the first screen. */
  readonly piles: readonly Pile[];
  readonly seen: Pile;
}
export function pilesOf(decks: readonly Deck[], taste: Taste): Piles {
  const lower = lowering(taste);
  const age = new Map(taste.seen.map((id, i) => [id, i]));
  const sources = sourcesOf(decks, taste);
  const unseen = sources.map((source) => ({
    ...source,
    spots: source.spots.filter(({ card }) => !age.has(card.id)),
  }));
  const back = new Set(taste.returned);
  const near = unseen
    .flatMap(({ spots }) => spots)
    .filter(({ card }) => back.has(card.id) || taste.followed.has(card.channel))
    .toSorted((a, b) => Number(back.has(b.card.id)) - Number(back.has(a.card.id)));
  const wants = wished(unseen, taste, lower);
  const plain = unseen.filter(({ genre, spots }) => genre === "" && spots.length > 0);
  const rest = 1 - wants.reduce((sum, { share }) => sum + share, 0);
  const every = plain.map(({ language, spots }) =>
    pile(
      thin(spots, (genre) => lower(language, genre)),
      rest / plain.length,
    ),
  );
  const seen = sources
    .flatMap(({ spots }) => spots.filter(({ card }) => age.has(card.id)))
    .toSorted((a, b) => (age.get(a.card.id) ?? 0) - (age.get(b.card.id) ?? 0));
  return {
    lists: sources.map(({ language, genre, version }) => ({ language, genre, version })),
    piles: [
      ...every.slice(0, 1),
      ...(near.length > 0 ? [pile(near, CLOSE, 1)] : []),
      ...wants,
      ...every.slice(1),
    ],
    seen: pile(seen, 1),
  };
}
