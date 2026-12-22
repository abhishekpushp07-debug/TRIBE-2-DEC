// Slips as people make them, by rule: the same ones for the same number.
import { mixed } from "./search-titles.ts";

const ROMAN = Array.from("abdeghijklmnoprstuv");
const HINDI = Array.from("कगचजतदनपबमरलवसहािीुूेो");
const letter = (code: string, seed: number): string => {
  const letters = /[a-z]/iu.test(code) ? ROMAN : HINDI;
  return letters[seed % letters.length] ?? "a";
};
type Change = (codes: string[], at: number, other: string) => void;
const CHANGES: readonly Change[] = [
  (codes, at, other) => codes.splice(at, 1, other),
  (codes, at) => codes.splice(at, 1),
  (codes, at, other) => codes.splice(at, 0, other),
  (codes, at) => codes.splice(at, 2, ...codes.slice(at, at + 2).toReversed()),
];
/** One letter wrong, missing, one too many, or two in the wrong order. */
export function slip(text: string, seed: number): string {
  const codes = Array.from(text);
  const places = codes.flatMap((code, i) => (code === " " ? [] : [i]));
  const at = places[mixed(seed) % places.length] ?? 0;
  const other = letter(codes[at] ?? "", mixed(seed + 7));
  // The last letter of a word has none after it to change places with.
  const kinds = [undefined, " "].includes(codes[at + 1]) ? 3 : 4;
  CHANGES[mixed(seed + 3) % kinds]?.(codes, at, other);
  const made = codes.join("");
  return made === text ? slip(text, seed + 1) : made;
}
/** Letters without a meaning. */
export function nonsense(seed: number): string {
  const letters = Array.from("bcdfghjklmnpqrstvwxyzaeiou");
  return Array.from({ length: 8 + (seed % 6) }, (_, i) => letters[mixed(seed * 17 + i) % 26]).join(
    "",
  );
}
