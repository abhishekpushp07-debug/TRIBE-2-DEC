// VD-411, VD-412.05 (plan 07): what the shelves of home are called, and which cards stand on them.
import { type Card, shown } from "./cards";

interface Title {
  readonly en: string;
  readonly hi: string;
}
/** An app that does not know a kind or a genre shows this title, so a new one needs no new app (VD-411.12). */
const TITLES: Readonly<Record<string, Title | undefined>> = {
  trending: { en: "Trending now", hi: "अभी चर्चा में" },
  fresh: { en: "New dramas", hi: "नए ड्रामा" },
  picks: { en: "Picked by us", hi: "हमारी पसंद" },
  complete: { en: "Complete dramas", hi: "पूरे ड्रामा" },
  romance: { en: "Romance", hi: "रोमांस" },
  family: { en: "Family", hi: "परिवार" },
  revenge: { en: "Revenge", hi: "बदला" },
  thriller: { en: "Thriller", hi: "थ्रिलर" },
  crime: { en: "Crime", hi: "अपराध" },
  mystery: { en: "Mystery", hi: "रहस्य" },
  comedy: { en: "Comedy", hi: "कॉमेडी" },
  horror: { en: "Horror", hi: "डरावनी" },
  fantasy: { en: "Fantasy", hi: "फैंटेसी" },
  action: { en: "Action", hi: "एक्शन" },
  youth: { en: "Youth", hi: "युवा" },
  history: { en: "History", hi: "इतिहास" },
  devotional: { en: "Devotional", hi: "भक्ति" },
  social: { en: "Society", hi: "समाज" },
};

const CARDS = 10;
/** On the first three shelves no drama stands twice. */
const APART = 3;

export interface Shelf {
  readonly kind: string;
  readonly genre: string;
  readonly version: number | null;
  readonly dramas: readonly Card[];
}
/** The cards of a shelf, or none: it is full or not there. Only the first one, and what the house picked, may be shorter. */
function standing({ kind, dramas }: Shelf, place: number, taken: ReadonlySet<string>): Card[] {
  const free = place < APART ? dramas.filter(({ id }) => !taken.has(id)) : dramas;
  const short = place === 0 || kind === "picks";
  return short || free.length >= CARDS ? free.slice(0, CARDS) : [];
}
/** The list behind a shelf. The house's own shelf has none. */
function behind({ kind, genre, version }: Shelf) {
  if (version === null) return null;
  return kind === "genre" ? { list: "feed", genre, version } : { list: kind, genre: null, version };
}
export function shelvesOf(rows: readonly Shelf[]): object[] {
  const shelves: object[] = [];
  const taken = new Set<string>();
  for (const row of rows) {
    const cards = standing(row, shelves.length, taken);
    if (cards.length === 0) continue;
    for (const { id } of cards) taken.add(id);
    const name = row.kind === "genre" ? row.genre : row.kind;
    const title = TITLES[name] ?? { en: name, hi: name };
    const more = behind(row);
    const dramas = cards.map(shown);
    shelves.push({ kind: row.kind, genre: more?.genre ?? null, title, more, dramas });
  }
  return shelves;
}
