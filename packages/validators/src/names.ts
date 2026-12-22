// VD-602.01 (plan 08): which episode a file is, and its title, read from the names of a set of files. A number counts only when
// the name itself or its whole set leaves no other reading; every other one is marked, and the creator says it. This file imports
// nothing, so that a page can load it alone.

/** missing: no number between 1 and 500. doubtful: it can be read in two ways. double: another file has it too. */
export type Doubt = "missing" | "doubtful" | "double";
export interface NamedFile {
  readonly name: string;
  readonly kind: "video" | "cover" | "caption";
  readonly number: number | null;
  readonly season: number | null;
  readonly title: string;
  /** Of a caption: the language in its name. */
  readonly language: string | null;
  readonly doubt: Doubt | null;
}

/** Zero in each script with digits of its own, from Arabic to Malayalam. */
const ZEROS = [0x660, 0x6f0, 0x966, 0x9e6, 0xa66, 0xae6, 0xb66, 0xbe6, 0xc66, 0xce6, 0xd66];
const ascii = (digit: string): string => {
  const at = digit.codePointAt(0) ?? 0;
  const zero = ZEROS.find((start) => at >= start && at < start + 10);
  return zero === undefined ? digit : String(at - zero);
};
const UNSEEN = /[\u200B\u200E\u200F\u202A-\u202E\u2060\u2066-\u2069\uFEFF]/gu;
const plain = (text: string): string =>
  text
    .normalize("NFKC")
    .replaceAll(UNSEEN, "")
    .replaceAll(/\p{Nd}/gu, ascii);
const words = (list: string): string[] => plain(list).split(/\s+/u);
/** Any of these words, the longest first. */
const oneOf = (list: string): string =>
  words(list)
    .toSorted((a, b) => b.length - a.length)
    .join("|");

const EPISODE =
  oneOf(`episode episod epsiode eps epi ep kadi एपिसोड एपीसोड ऐपिसोड कड़ी कडी পর্ব পৰ্ব এপিসোড ఎపిసోడ్ எபிசோட்
  எபிசோடு அத்தியாயம் قسط ایپیسوڈ એપિસોડ ಸಂಚಿಕೆ ಎಪಿಸೋಡ್ ଏପିସୋଡ ଏପିସୋଡ୍ എപ്പിസോഡ് അധ്യായം ਐਪੀਸੋਡ ਕਿਸ਼ਤ`);
/** Also said of a second drama: "Khoon Part 2". */
const PART = oneOf(
  "part pt bhaag bhag chapter ch भाग पार्ट अध्याय चैप्टर খণ্ড భాగం பகுதி பாகம் حصہ ભાગ ಭಾಗ ଭାଗ ഭാഗം ਭਾਗ",
);
const SEASON = oneOf("season सीज़न सीजन সিজন సీజన్ சீசன் سیزن સીઝન ಸೀಸನ್ ସିଜନ സീസൺ ਸੀਜ਼ਨ");
const NTH = "(?:st|nd|rd|th|वां|वाँ|वा|वीं|ला|रा|था)";
const GAP = "[ .#|:-]*(?:(?:no|number|नं|नंबर|नम्बर)[ .#|:-]*)?";
const START = "(?<![\\p{L}\\p{M}\\p{N}])";
const END = "(?![\\p{L}\\p{M}\\p{N}])";
/** One of these words and its number. A digit may stand before it: S2E03. */
const mark = (list: string, letter: string): RegExp =>
  new RegExp(
    `(?<![\\p{L}\\p{M}])(?:(?:${list})${GAP}|${letter})(\\d{1,4})(?!\\d)(?:${NTH}${END})?`,
    "giu",
  );
const IN_SEASON = mark(SEASON, "s");
const IN_PART = mark(PART, "(?!)");
const EPISODES = mark(EPISODE, "e[ -]?");
const EPISODES_AND_PARTS = mark(`${EPISODE}|${PART}`, "e[ -]?");
const LOOSE = /(?<![\p{N}.])(?:\d{1,3}(?![\p{L}\p{M}\p{N}%]|\.\d)|(?<=^ *)0\d{1,2}(?=\p{L}))/gu;
/** Other ways to write a season and an episode: 2x11, 1st episode, #7. */
const CROSS = new RegExp(`${START}(\\d{1,2})x(\\d{2,3})${END}`, "giu");
const AFTER = new RegExp(
  `${START}(\\d{1,3}) ?${NTH}?[ .-]*(?:${EPISODE})${END}(?!${GAP}\\d)`,
  "giu",
);
const HASH = /(?<=^|[ |(])#(?=\d)/gu;

const DAY = "(?:0[1-9]|[12]\\d|3[01])";
const MONTH =
  "jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?";
/** Numbers and signs that say nothing about the episode: days and times, sizes and speeds, versions, totals. */
const NOISE = new RegExp(
  `${START}(?:${[
    `(?:19|20)\\d\\d[-_. ]?(?:0[1-9]|1[0-2])[-_. ]?${DAY}(?:[-_ T.]*(?:at )?\\d\\d[-_.:]?\\d\\d(?:[-_.:]?\\d\\d(?:\\d{3})?)?(?: ?[ap]m)?)?`,
    "\\d\\d?[-_. ]\\d\\d?[-_. ](?:19|20)\\d\\d",
    `\\d\\d?[ -]?(?:${MONTH})(?:[ -]?(?:19|20)?\\d\\d)?`,
    "\\d{3,4}[pi](?:\\d\\d)?|[248]k|\\d\\d ?fps|\\d{3,4}x\\d{3,4}|9[x:-]16|4[x:-]5",
    "[hx][ .]?26[45]|hevc|aac|web-?(?:dl|rip)|full ?hd|[fu]?hd|hdr|hq",
    "\\d+(?:\\.\\d+)? ?(?:[mg]b|[km]b(?:ps|its?)|secs?|seconds?|mins?|minutes?)",
    "v(?:er(?:sion)?)?[ ._-]?\\d+(?:\\.\\d+)*|(?:draft|final|copy|export)[ _-]?\\d{1,2}|copy of",
    "wa\\d{4}|of[ _-]\\d{1,3}",
  ].join("|")})${END}`,
  "giu",
);
/** An editor's notes: no title when nothing else is left, and the first ones never at the end of a title. */
const LAST = "final copy draft edited export render master फाइनल फ़ाइनल";
const NOTES = new Set(
  words(`${LAST} edit exported rendered new ok okay done latest vertical reel reels short shorts full clean upload approved
    cut official insta instagram yt youtube sub subs subtitled hin eng episode cover poster thumbnail thumb hindi english bengali bangla telugu marathi tamil urdu gujarati kannada odia
    malayalam punjabi assamese bhojpuri`),
);
const LAST_NOTE = new RegExp(`(?: +[([]?(?:final cut|${oneOf(LAST)})[)\\]]?)+$`, "iu");
/** About an episode and not the episode; or numbered by a camera or an editor's program. */
const ODD = new RegExp(
  `${START}(?:trailer|teaser|promo|bts|recap|bloopers?|behind the scenes|ट्रेलर|टीज़र|प्रोमो|(?:scene|shot|take|clip) ?\\d+)${END}|^(?:${oneOf(
    "img vid dsc mvi mov pxl gopr dji sequence timeline untitled video project render output",
  )})[ (]*\\d`,
  "iu",
);
/** The number a mark gives is split or doubled: 7a, 8.5, 1-2, 3 to 4. */
const SPLIT =
  /^(?:[a-z](?![\p{L}\p{M}])|\.\d|(?: *(?:[-&+|]|to|se|and|aur)? *(?<!\d)\d{1,3}(?!\d))+ *$)/iu;

/** The languages of a caption: the code, the longer code of older files, the English name. */
const SPOKEN = new Map(
  `hi hin hindi, en eng english, bn ben bengali bangla, te tel telugu, mr mar marathi, ta tam tamil, ur urd urdu,
   gu guj gujarati, kn kan kannada, or ori odia, ml mal malayalam, pa pan punjabi, as asm assamese, bho bhojpuri`
    .split(/,\s+/u)
    .flatMap((names) => words(names).map((name) => [name, words(names)[0] ?? ""])),
);
const CAPTION = /(?:[ ._([-]+([a-z]{2,10})(?:-[a-z]{2})?[)\]]*)?\.(?:srt|vtt)$/iu;
const PICTURE = /\.(?:jpe?g|png|webp)$/iu;
const FILM = /(?:\.(?:mp4|m4v|mov|webm|mkv|avi|3gp))+$/iu;
type Told = Pick<NamedFile, "kind" | "language"> & { readonly stem: string };
/** What the end of a name tells: film, cover, or caption with its language. */
function told(file: string): Told {
  const [end, word = ""] = CAPTION.exec(file) ?? [];
  if (end !== undefined) {
    const language = SPOKEN.get(word.toLowerCase()) ?? null;
    return { kind: "caption", language, stem: file.slice(0, -end.length) };
  }
  const kind = PICTURE.test(file) ? "cover" : "video";
  return { kind, language: null, stem: file.replace(kind === "cover" ? PICTURE : FILM, "") };
}

/** A name with single spaces, a bar for every stronger sign, and one way to write "season 2, episode 11": S2 E11. */
function tidied(stem: string): string {
  const joined = stem.trim().includes(" ") ? /_/gu : /[_-]|(?<!\d)\.|\.(?!\d)/gu;
  const text = stem
    .replaceAll(NOISE, " ")
    .replaceAll(/[([{【][ _-]*[)\]}】]/gu, " ")
    .replaceAll(/ *[|~•;:,] *| +[-–—]+ +|_+-+_+| *[–—] */gu, " | ")
    .replaceAll(joined, " ")
    .replaceAll(HASH, "E")
    .replaceAll(CROSS, "S$1 E$2")
    .replaceAll(AFTER, "E$1 ")
    .replaceAll(/ {2,}/gu, " ")
    .trim();
  // "Rang 9 (1)" is a copy of 9; "Rang (1)" is the first of a selection that Windows numbered.
  const original = text.replace(/ *\(\d{1,2}\)$/u, "");
  return /\d/u.test(original) ? original : text;
}

interface Piece {
  readonly value: number;
  readonly at: number;
  readonly end: number;
}
const pieces = (pattern: RegExp, text: string): Piece[] =>
  Array.from(text.matchAll(pattern), (match) => ({
    value: Number(match[1] ?? match[0]),
    at: match.index,
    end: match.index + match[0].length,
  }));
const possible = ({ value }: Piece): boolean => value >= 1 && value <= 500;
/** What stands in one name, before anything is decided. */
interface Look extends Told {
  readonly name: string;
  readonly text: string;
  readonly season: number | null;
  readonly marks: readonly Piece[];
  /** Where the season and the marks stand: no title is there. */
  readonly taken: readonly Piece[];
  /** The numbers without a mark, in their order. */
  readonly loose: readonly Piece[];
}
function look(name: string, marked: RegExp): Look {
  const path = plain(name).split(/[/\\]/u);
  const file = told(path.pop() ?? "");
  const text = tidied(file.stem);
  const [seasons, marks] = [pieces(IN_SEASON, text), pieces(marked, text)];
  const taken = [...seasons, ...marks];
  const free = ({ at }: Piece) => taken.every((piece) => at < piece.at || at >= piece.end);
  const loose = pieces(LOOSE, text).filter((piece) => possible(piece) && free(piece));
  const [season] = [...seasons, ...pieces(IN_SEASON, path.at(-1) ?? "")];
  return { ...file, name, text, season: season?.value ?? null, marks, taken, loose };
}

/** Numbers in one place of at least three names, all different and next to each other, can only be the episodes; of five names
 * and more some may be missing. */
function runs(column: readonly (Piece | undefined)[]): boolean {
  const values = column.flatMap((piece) => piece?.value ?? []);
  const wide = Math.max(...values) - Math.min(...values);
  const most = values.length < 5 ? values.length : 2 * values.length;
  return values.length > 2 && new Set(values).size === values.length && wide < most;
}
/** Two of three: it begins a stretch between stronger signs, it ends one, a nought stands before it. */
function clear(text: string, { at, end }: Piece): boolean {
  const begins = /(?:^|\|) *[([【]?$/u.test(text.slice(0, at));
  const ends = /^ *(?:$|[|.)\]】])/u.test(text.slice(end));
  return [begins, ends, text[at] === "0"].filter(Boolean).length > 1;
}
interface Choice {
  readonly piece: Piece | undefined;
  readonly doubt: Doubt | null;
}
const ENDS = [(loose: Look["loose"]) => loose[0], (loose: Look["loose"]) => loose.at(-1)];
function choose({ marks, loose, text }: Look, peers: readonly Look[]): Choice {
  const [marked, second] = marks;
  if (marked) {
    const split = second !== undefined || SPLIT.test(text.slice(marked.end));
    return { piece: marked, doubt: split ? "doubtful" : null };
  }
  const open = peers.filter((peer) => peer.marks.length === 0 && peer.loose.length > 0);
  const running = ENDS.filter((end) => runs(open.map((peer) => end(peer.loose))));
  const ways = [running.map((end) => end(loose)), loose.filter((piece) => clear(text, piece))];
  const sure = ways.map((way) => [...new Set(way)]).find((way) => way.length === 1);
  return { piece: sure ? sure[0] : loose.at(-1), doubt: sure ? null : "doubtful" };
}

/** One stretch of a name between two signs, as a title: "" when it holds only notes or no letter. */
function titled(stretch: string): string {
  const text = stretch.replaceAll(/^[ .,)\]}】>-]+|[ .,([{【<-]+$/gu, "").replace(LAST_NOTE, "");
  const bare = text
    .toLowerCase()
    .replaceAll(/[#()[\]\d]/gu, "")
    .split(" ");
  const empty = bare.every((word) => word === "" || NOTES.has(word));
  return empty || !/\p{L}/u.test(text) ? "" : text.replace(/^[([{【](.*)[)\]}】]$/u, "$1");
}
type Sides = readonly [after: string[], before: string[]];
function sidesOf({ text, taken }: Look, { piece }: Choice): Sides {
  let rest = text;
  for (const { at, end } of taken)
    rest = `${rest.slice(0, at)}${"|".repeat(end - at)}${rest.slice(end)}`;
  const titles = (side: string) =>
    side
      .split("|")
      .map(titled)
      .filter((title) => title !== "");
  return [titles(rest.slice(piece?.end ?? 0)), titles(rest.slice(0, piece?.at ?? 0))];
}
const MOST = 120; // letters in a title
/** What follows the number, else what stands before it, without what most of the set says too: that is the drama's name. */
function titlesOf(sides: readonly Sides[], drama: string): string[] {
  const low = (title: string) => title.toLowerCase();
  const said = sides.flatMap((side) => [...new Set(side.flat().map(low))]);
  const own = (title: string) => {
    const times = said.filter((other) => other === low(title)).length;
    return low(title) !== low(drama) && (times < 2 || times * 2 <= sides.length);
  };
  return sides.map((side) => {
    const [title = ""] = side.map((titles) => titles.filter(own).join(" - ")).filter(Boolean);
    return title
      .slice(0, MOST)
      .replace(/\p{Cs}$/u, "")
      .trim();
  });
}

const doubtOf = ({ text }: Look, { piece, doubt }: Choice): Doubt | null => {
  if (!piece || !possible(piece)) return "missing";
  return ODD.test(text) ? "doubtful" : doubt;
};
/** `drama` is the title of the drama: a file that says it says nothing about its episode. */
export function readNames(names: readonly string[], drama = ""): NamedFile[] {
  // "Khoon Part 2 - 11": the part that every file names is the drama's, and no episode.
  const parts = new Set(names.map((name) => pieces(IN_PART, plain(name))[0]?.value));
  const marked = names.length > 2 && parts.size === 1 ? EPISODES : EPISODES_AND_PARTS;
  const looks = names.map((name) => look(name, marked));
  const shelf = ({ kind, language }: Omit<Told, "stem">) => `${kind} ${String(language)}`;
  const chosen = looks.map((one) => {
    const peers = looks.filter((peer) => shelf(peer) === shelf(one));
    return { one, choice: choose(one, peers) };
  });
  const films = chosen.filter(({ one }) => one.kind === "video");
  const titles = titlesOf(
    films.map(({ one, choice }) => sidesOf(one, choice)),
    plain(drama),
  );
  const files = chosen.map(({ one, choice }): NamedFile => {
    const { name, kind, language, text } = one;
    const doubt = doubtOf(one, choice);
    const [, pair] = /^(\d{1,2})[ |-]+\d{1,3}$/u.exec(text) ?? [];
    const season = pair === undefined ? one.season : Number(pair);
    const title = titles[films.findIndex((film) => film.one === one)] ?? "";
    const number = doubt === "missing" ? null : (choice.piece?.value ?? null);
    return { name, kind, number, season, title, language, doubt };
  });
  const place = (file: NamedFile) => `${shelf(file)} ${String(file.number)}`;
  const places = files.filter(({ doubt }) => doubt === null).map(place);
  return files.map((file) => {
    const twice = file.doubt === null && places.filter((p) => p === place(file)).length > 1;
    return twice ? { ...file, doubt: "double" } : file;
  });
}
