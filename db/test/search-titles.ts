// Made-up titles for the search tests and its benchmark: the same ones for the same number, in Devanagari and as people type
// them in Roman letters. A few words are common and most are rare, as in real titles: the most common one of 60,000 stands in
// about 7 of 100 titles.
const CONSONANTS =
  "क=k ख=kh ग=g घ=gh च=ch ज=j झ=jh ट=t ठ=th ड=d त=t थ=th द=d ध=dh न=n प=p फ=ph ब=b भ=bh म=m य=y र=r ल=l व=v श=sh स=s ह=h".split(
    " ",
  );
const VOWELS = "ा=aa ि=i ी=ee ु=u ू=oo े=e ो=o".split(" ");
const pair = (list: readonly string[], i: number): [string, string] => {
  const [native = "", roman = ""] = (list[i % list.length] ?? "").split("=");
  return [native, roman];
};

export interface Word {
  hindi: string;
  roman: string;
}
/** Evenly spread over 32 bits: the same number always gives the same one. */
export function mixed(seed: number): number {
  let x = Math.imul(seed ^ 0x9e_37_79_b9, 0x85_eb_ca_6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2_b2_ae_35);
  return (x ^ (x >>> 16)) >>> 0;
}
/** Word number `n`: two to four syllables, no two numbers alike in both. */
export function word(n: number): Word {
  let left = mixed(n * 7 + 3);
  const syllables = 2 + (left % 3);
  const made = { hindi: "", roman: "" };
  for (let i = 0; i < syllables; i += 1) {
    const [consonant, vowel] = [pair(CONSONANTS, left), pair(VOWELS, Math.floor(left / 27))];
    made.hindi += consonant[0] + vowel[0];
    made.roman += consonant[1] + vowel[1];
    left = mixed(left + i);
  }
  return made;
}

export const words = (first: number, count: number): Word[] =>
  Array.from({ length: count }, (_, n) => word(first + n));

/** The numbers of the two to five words of title `n` out of `words` words. */
export function titleOf(n: number, words: number): number[] {
  const count = 2 + (mixed(n) % 4);
  return Array.from({ length: count }, (_, i) => {
    const share = mixed(n * 11 + i * 5 + 1) / 2 ** 32;
    return Math.floor(3 * ((words + 3) / 3) ** share) - 3;
  });
}
export const inHindi = (title: readonly number[]): string =>
  title.map((n) => word(n).hindi).join(" ");
export const inRoman = (title: readonly number[]): string =>
  title.map((n) => word(n).roman).join(" ");
