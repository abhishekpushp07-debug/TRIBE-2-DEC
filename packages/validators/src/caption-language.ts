// VD-217.07. Do the letters of a text fit the language it is said to be in? The catalogue's languages have eleven scripts.
const SCRIPTS: readonly [RegExp, readonly string[]][] = [
  [/\p{Script=Devanagari}/gu, ["hi", "mr", "bho"]],
  [/\p{Script=Latin}/gu, ["en"]],
  [/\p{Script=Bengali}/gu, ["bn", "as"]],
  [/\p{Script=Telugu}/gu, ["te"]],
  [/\p{Script=Tamil}/gu, ["ta"]],
  [/\p{Script=Arabic}/gu, ["ur"]],
  [/\p{Script=Gujarati}/gu, ["gu"]],
  [/\p{Script=Kannada}/gu, ["kn"]],
  [/\p{Script=Oriya}/gu, ["or"]],
  [/\p{Script=Malayalam}/gu, ["ml"]],
  [/\p{Script=Gurmukhi}/gu, ["pa"]],
];
/** Enough letters to know a script by, and quick for a file of any size. */
const SAMPLE = 20_000;

/** The languages these letters could be, or null when they fit. Some English in a Hindi drama is no doubt. */
export function languageDoubt(text: string, language: string): readonly string[] | null {
  const sample = text.slice(0, SAMPLE);
  const count = (letters: RegExp) => sample.match(letters)?.length ?? 0;
  const found = SCRIPTS.map(([letters, languages]) => ({ languages, count: count(letters) }));
  const own = found.find(({ languages }) => languages.includes(language))?.count ?? 0;
  if (own * 2 >= count(/[\p{L}\p{M}]/gu)) return null;
  const [most] = found.filter((one) => one.count > 0).sort((a, b) => b.count - a.count);
  return most?.languages ?? [];
}
