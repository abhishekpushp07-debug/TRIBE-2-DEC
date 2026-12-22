// VD-711.03. Which of a hundred thousand prints are worth a closer look. The index of the database knows every stored word of
// a print; here the words of a new file are asked for, and what comes back is ranked. VD-711.07: seconds that three other
// accounts show as well are an intro, a logo or a title: they lead to nobody.

/** Where in a print a word of the index comes from. */
export type Places = Map<number, number[]>;
interface Word {
  word: number;
  weak: readonly number[];
  place: number;
}
/** Writes a word down, and what it becomes when its weakest bits fall the other way in a copy. */
export function note(places: Places, { word, weak, place }: Word): void {
  if (word === 0) return;
  for (let turned = 0; turned < 1 << weak.length; turned++) {
    let other = word;
    for (const [i, bit] of weak.entries()) if ((turned & (1 << i)) !== 0) other ^= 1 << bit;
    const known = places.get(other);
    if (known) known.push(place);
    else places.set(other, [place]);
  }
}

/** A word of mine that a stored print holds too. `key` null: the very same file. */
export interface Hit {
  key: number | null;
  seq: string;
  owner_id: string | null;
}
/** A place of a picture word is its second times this, and which piece of that second's print it is. */
export const PIECES = 16;
/** So many other accounts make a second common. */
const COMMON = 3;
const MOST = 40;

interface Rival {
  owner: string | null;
  /** Which pieces of each second of mine it holds, one bit each. */
  seen: Map<number, number>;
  heard: number;
}
export interface Near {
  /** Seconds of mine that many accounts show. */
  common: Set<number>;
  /** The most alike first. */
  pictures: string[];
  sounds: string[];
  /** Prints of the very same file. */
  same: Set<string>;
}

const several = (pieces: number): boolean => (pieces & (pieces - 1)) !== 0;
function count(pieces: number): number {
  let n = 0;
  for (let left = pieces; left !== 0; left &= left - 1) n++;
  return n;
}
function rivals(places: { pictures: Places; sounds: Places }, hits: readonly Hit[]) {
  const found = new Map<string, Rival>();
  for (const { key, seq, owner_id: owner } of hits) {
    if (key === null) continue;
    const rival = found.get(seq) ?? { owner, seen: new Map(), heard: 0 };
    found.set(seq, rival);
    for (const place of places.pictures.get(key) ?? []) {
      const second = Math.floor(place / PIECES);
      rival.seen.set(second, (rival.seen.get(second) ?? 0) | (1 << (place % PIECES)));
    }
    rival.heard += Number(places.sounds.has(key));
  }
  return found;
}
function commonSeconds(found: Iterable<Rival>): Set<number> {
  const owners = new Map<number, Set<string>>();
  for (const { owner, seen } of found)
    for (const [second, pieces] of seen) {
      if (owner === null || !several(pieces)) continue;
      owners.set(second, (owners.get(second) ?? new Set()).add(owner));
    }
  return new Set([...owners].filter(([, who]) => who.size >= COMMON).map(([second]) => second));
}
/** One word alone is chance. */
const ranked = (scores: [string, number][]): string[] =>
  scores
    .filter(([, score]) => score >= 2)
    .sort((a, b) => b[1] - a[1])
    .slice(0, MOST)
    .map(([seq]) => seq);

export function nearest(places: { pictures: Places; sounds: Places }, hits: readonly Hit[]): Near {
  const found = rivals(places, hits);
  const common = commonSeconds(found.values());
  const looks = [...found].map(([seq, { seen }]): [string, number] => {
    let score = 0;
    for (const [second, pieces] of seen) if (!common.has(second)) score += count(pieces);
    return [seq, score];
  });
  return {
    common,
    pictures: ranked(looks),
    sounds: ranked([...found].map(([seq, { heard }]) => [seq, heard])),
    same: new Set(hits.filter(({ key }) => key === null).map(({ seq }) => seq)),
  };
}
