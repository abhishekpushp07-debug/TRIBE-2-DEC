// VD-516: the normal form a text is judged in. One entry on the word list then catches its other spellings: case, accents,
// look-alike letters, stretched letters, letters set apart, and Hindi in Devanagari or in Roman letters.
// It is only ever compared with other normal forms, never shown.

const pairs = (text: string): Partial<Record<string, string>> =>
  Object.fromEntries(
    text.split(" ").map((pair) => {
      const [from = "", to = ""] = pair.split("=");
      return [from, to] as const;
    }),
  );
const CONSONANTS = pairs(
  "क=k ख=kh ग=g घ=gh ङ=n च=ch छ=chh ज=j झ=jh ञ=n ट=t ठ=th ड=d ढ=dh ण=n त=t थ=th द=d ध=dh न=n " +
    "प=p फ=f ब=b भ=bh म=m य=y र=r ल=l ळ=l व=v श=sh ष=sh स=s ह=h",
);
const VOWELS = pairs(
  "अ=a आ=a इ=i ई=i उ=u ऊ=u ऋ=ri ए=e ऐ=ai ऑ=o ओ=o औ=au ा=a ि=i ी=i ु=u ू=u ृ=ri े=e ै=ai ॉ=o ो=o ौ=au " +
    "ं=n ँ=n ः=h ०=0 १=1 २=2 ३=3 ४=4 ५=5 ६=6 ७=7 ८=8 ९=9",
);
const LOOK_ALIKES = pairs(
  "а=a в=b е=e і=i к=k м=m н=h о=o р=p с=c т=t у=y х=x α=a ε=e ι=i κ=k ν=v ο=o ρ=p τ=t υ=u ı=i",
);
const DIGITS = pairs("0=o 1=i 3=e 4=a 5=s 7=t");
const BETWEEN_LETTERS = pairs("@=a $=s !=i");

const NUKTA = "़";
const VIRAMA = "्";
// Nasal signs, full vowels and consonants: before one of these a consonant carries its own "a".
const FULL_LETTER = /^[\u0901-\u0939]/u;
function roman(word: string): string {
  const letters = Array.from(word).filter((letter) => letter !== NUKTA);
  return letters
    .map((letter, at) => {
      const consonant = CONSONANTS[letter];
      if (consonant === undefined) return VOWELS[letter] ?? (letter === VIRAMA ? "" : letter);
      return FULL_LETTER.test(letters[at + 1] ?? "") ? `${consonant}a` : consonant;
    })
    .join("");
}

function fold(word: string): string {
  const latin = roman(word)
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/./gu, (letter) => LOOK_ALIKES[letter] ?? letter);
  const spelled = /\p{L}/u.test(latin)
    ? latin.replace(/\d/gu, (digit) => DIGITS[digit] ?? digit)
    : latin;
  return spelled
    .replace(/e{2,}/gu, "i")
    .replace(/o{2,}/gu, "u")
    .replaceAll("ph", "f")
    .replaceAll("w", "v")
    .replace(/(.)\1+/gu, "$1");
}

const WORD = /[\p{L}\p{M}\p{N}]+/gu;
const RUN = /(?<!\S)\p{L}\p{M}*(?:\s+\p{L}\p{M}*(?!\S))+/gu;
const words = (text: string) => (text.match(WORD) ?? []).map(fold).join(" ");

/** The words of a text in normal form, one space around each; a second time with split words joined, if that differs. */
export function plain(text: string): string {
  const clean = text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/\p{Cf}/gu, "")
    .replace(/(?<=\p{L})[@$!](?=[\p{L}\p{N}])/gu, (sign) => BETWEEN_LETTERS[sign] ?? sign);
  const apart = words(clean);
  const joined = words(
    clean.replace(/[^\p{L}\p{M}\p{N}\s]/gu, "").replace(RUN, (run) => run.replace(/\s/gu, "")),
  );
  return apart === joined ? ` ${apart} ` : ` ${apart} ${joined} `;
}
