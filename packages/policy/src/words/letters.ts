// VD-516: one letter for every way to write it, so that two spellings can be compared. Nothing made here is ever shown.

export const pairs = (text: string): Partial<Record<string, string>> =>
  Object.fromEntries(
    text.split(" ").map((pair) => {
      const [from = "", to = ""] = pair.split("=");
      return [from, to] as const;
    }),
  );
const CONSONANTS = pairs(
  "क=k ख=kh ग=g घ=gh ङ=n च=ch छ=chh ज=j झ=jh ञ=n ट=t ठ=th ड=d ढ=dh ण=n त=t थ=th द=d ध=dh न=n ऩ=n " +
    "प=p फ=f ब=b भ=bh म=m य=y र=r ऱ=r ल=l ळ=l ऴ=l व=v श=sh ष=sh स=s ह=h",
);
// The last two are Gurmukhi's nasal sign and its sign for a doubled letter, moved here by `hindi`.
const VOWELS = pairs(
  "अ=a आ=a इ=i ई=i उ=u ऊ=u ऋ=ri ए=e ऎ=e ऐ=ai ऑ=o ऒ=o ओ=o औ=au ा=a ि=i ी=i ु=u ू=u ृ=ri े=e ॆ=e ै=ai ॉ=o ॊ=o " +
    "ो=o ौ=au ं=n ँ=n ः=h ०=0 १=1 २=2 ३=3 ४=4 ५=5 ६=6 ७=7 ८=8 ९=9 ॰=n ॱ=",
);
// Cyrillic, Armenian, Greek, small capitals and letters with a stroke.
const LOOK_ALIKES = pairs(
  "а=a в=b е=e і=i к=k м=m н=h о=o р=p с=c т=t у=y х=x ѕ=s ј=j һ=h ԁ=d ԛ=q ԝ=w ո=n ս=u օ=o " +
    "α=a β=b ε=e η=n ι=i κ=k ν=v ο=o ρ=p τ=t υ=u χ=x ω=w " +
    "ᴀ=a ʙ=b ᴄ=c ᴅ=d ᴇ=e ꜰ=f ɢ=g ʜ=h ɪ=i ᴊ=j ᴋ=k ʟ=l ᴍ=m ɴ=n ᴏ=o ᴘ=p ʀ=r ꜱ=s ᴛ=t ᴜ=u ᴠ=v ᴡ=w ʏ=y ᴢ=z " +
    "ı=i ɑ=a ɡ=g ø=o ł=l đ=d ħ=h ŧ=t ƀ=b ɨ=i",
);
const DIGITS = pairs("0=o 1=i 3=e 4=a 5=s 6=g 7=t 8=b 9=g");

const code = (sign: string): number => sign.codePointAt(0) ?? 0;
/** White letters in dark tiles or circles, and the letters of flags: each run begins with its A. */
const TILE = /[\u{1f150}-\u{1f169}\u{1f170}-\u{1f189}\u{1f1e6}-\u{1f1ff}]/gu;
const FIRST_TILES = [0x1f1e6, 0x1f170, 0x1f150];
function letterOf(tile: string): string {
  const first = FIRST_TILES.find((start) => code(tile) >= start) ?? 0;
  return String.fromCodePoint(97 + code(tile) - first);
}
/** Small letters of normal width, without invisible signs. The flag of India is no word. */
export const tidy = (text: string): string =>
  text
    .replaceAll("🇮🇳", " ")
    .replace(TILE, letterOf)
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\p{Cf}\p{DI}]/gu, "");
export const alike = (text: string): string =>
  text.replace(/./gu, (letter) => LOOK_ALIKES[letter] ?? letter);

// Bengali, Gurmukhi, Gujarati and the southern scripts stand in blocks of their own in the order of Devanagari.
const hindi = (word: string) =>
  word.replace(/[\u0980-\u0d7f]/gu, (sign) => String.fromCodePoint(0x900 + (code(sign) % 0x80)));
const NUKTA = "़";
const VIRAMA = "्";
// Nasal signs, full vowels and consonants: before one of these a consonant carries its own "a".
const FULL_LETTER = /^[\u0901-\u0939]/u;
const STUTTER = /([\u0904-\u0939]\p{M}*)\1{2,}|(\p{M})\2+/gu;
// Hindi does not speak every "a" it writes: "मटका" is matka, "लगभग" is lagbhag. Between two syllables it falls silent, and of
// several in a row every other one, counted from the end.
const SILENT =
  /(?<=[\u0901-\u094c][क-ह])(?=(?:[क-ह]{2})*[क-ह][\u093e-\u094c\u0901-\u0914]|(?:[क-ह]{2})+(?:्|$))/gu;
function roman(word: string): string {
  const plain = hindi(word).replaceAll(NUKTA, "").replace(STUTTER, "$1$2");
  const letters = Array.from(plain.replace(SILENT, VIRAMA));
  return letters
    .map((letter, at) => {
      const consonant = CONSONANTS[letter];
      if (consonant === undefined) return VOWELS[letter] ?? (letter === VIRAMA ? "" : letter);
      return FULL_LETTER.test(letters[at + 1] ?? "") ? `${consonant}a` : consonant;
    })
    .join("");
}

/** One word in the letters a to z, spelled the one way all its spellings share. */
export function fold(word: string): string {
  const latin = alike(roman(word).normalize("NFD").replace(/\p{M}/gu, ""));
  const spelled = /\p{L}/u.test(latin)
    ? latin.replace(/\d/gu, (digit) => DIGITS[digit] ?? digit)
    : latin;
  return spelled
    .replace(/e{2,}/gu, "i")
    .replace(/o{2,}/gu, "u")
    .replaceAll("ph", "f")
    .replaceAll("ck", "k")
    .replaceAll("q", "k")
    .replaceAll("w", "v")
    .replaceAll("z", "j")
    .replace(/(\D)\1+/gu, "$1")
    .replace(/(?<=[^aeiou])v(?=[^aeiou])/gu, "u")
    .replace(/([bcdgjkst]h)\1+/gu, "$1");
}
