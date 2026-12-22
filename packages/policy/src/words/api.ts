// VD-516: the word filter, shared by comments, public names and search suggestions. `plain` is the normal form a text is
// judged in: one entry on a word list then catches its other spellings (case, accents, look-alike letters, stretched
// letters, letters set apart, Hindi in Devanagari or in Roman letters). It is only ever compared, never shown.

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

const alike = (text: string) => text.replace(/./gu, (letter) => LOOK_ALIKES[letter] ?? letter);
function fold(word: string): string {
  const latin = alike(roman(word).normalize("NFD").replace(/\p{M}/gu, ""));
  const spelled = /\p{L}/u.test(latin)
    ? latin.replace(/\d/gu, (digit) => DIGITS[digit] ?? digit)
    : latin;
  return spelled
    .replace(/e{2,}/gu, "i")
    .replace(/o{2,}/gu, "u")
    .replaceAll("ph", "f")
    .replaceAll("w", "v")
    .replace(/(.)\1+/gu, "$1")
    .replace(/([bcdgjkst]h)\1+/gu, "$1");
}

const WORD = /[\p{L}\p{M}\p{N}]+/gu;
const RUN = /(?<!\S)\p{L}\p{M}*(?:\s+\p{L}\p{M}*(?!\S))+/gu;
/** Small letters of normal width, without invisible signs. */
const tidy = (text: string) =>
  text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/\p{Cf}/gu, "");
const words = (text: string) => (text.match(WORD) ?? []).map(fold).join(" ");

// "kameeena" may be a stretched e or a long i, so both readings count.
const STRETCHED = /([eo])\1{2,}/gu;
const short = (text: string) => text.replace(STRETCHED, "$1");
/** One entry of a word list, or a word to look for, in normal form. */
export const normal = (text: string): string => words(short(tidy(text)));
/** A text as it was typed, tidied, and once more with the words in it joined that were set apart letter by letter. */
export function typed(text: string): [string, string] {
  const clean = tidy(text).replace(
    /(?<=\p{L})[@$!](?=[\p{L}\p{N}])/gu,
    (sign) => BETWEEN_LETTERS[sign] ?? sign,
  );
  const joined = clean
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, "")
    .replace(RUN, (run) => run.replace(/\s/gu, ""));
  return [clean, joined];
}
/** The words of a text in normal form, one space around each: as written, with split words joined, and with stretches cut. */
export function plain(text: string): string {
  const readings = typed(text).flatMap((form) => [form, short(form)]);
  return ` ${[...new Set(readings.map(words))].join(" ")} `;
}

// Digits of every script stand in tens, from zero to nine.
const DIGIT = /\p{Nd}/u;
function ascii(digit: string): string {
  const code = digit.codePointAt(0) ?? 0;
  let zero = code;
  while (DIGIT.test(String.fromCodePoint(zero - 1))) zero -= 1;
  return String((code - zero) % 10);
}

// Endings that are no words: after one of these even a written "dot" is a dot. "in", "me" and the like need the sign itself.
const SURE = "com|net|org|info|xyz|biz|io|co|कॉम|कोम";
const ENDINGS = `${SURE}|site|shop|club|store|online|live|app|link|top|tv|ly|gl|gg|cc|me|in|win|bet|ru|vip|click|dev|ai`;
const END = "(?![\\p{L}\\p{M}\\p{N}])";
// A dot may be a sign of another script, stand in brackets or be written out.
const DOT = new RegExp(
  `\\s*(?:[[({<]\\s*(?:\\.|dot|डॉट)\\s*[\\])}>]|[。｡․])\\s*|\\s+(?:dot|डॉट)\\s+(?=(?:${SURE})${END})`,
  "gu",
);
// Any ending counts when a path follows; "to" and other words count only so.
const LINK = new RegExp(
  `h(?:tt|xx)ps?\\s*:|\\bwww\\s*\\.|[\\p{L}\\p{N}-]{1,63}(?:\\.\\p{L}{2,24}/|(?:\\s*\\.(?:${ENDINGS})|\\s+\\.\\s*(?:com|net|org|xyz)|\\.\\s+com)${END})`,
  "u",
);
// A mobile number of India, with or without its prefix, or any number with a plus; whatever signs stand between the digits.
// Ten digits alone are no number: scores, times and lists of episodes or years have as many.
const GAP = "[^\\p{L}\\d]*";
const NUMBER = new RegExp(
  `(?<!\\d)(?:91|0)?${GAP}[6-9](?:${GAP}\\d){9}(?!\\d)|\\+(?:${GAP}\\d){10,15}`,
  "u",
);

/** The text in small Roman letters and digits where it only looks like something else. */
export const legible = (text: string): string => alike(tidy(text)).replace(/\p{Nd}/gu, ascii);

/** What a comment may never carry to others: an outside link or a phone number. */
export function signOf(text: string): "LINK" | "NUMBER" | null {
  const clean = legible(text).replace(DOT, ".");
  if (LINK.test(clean)) return "LINK";
  return NUMBER.test(clean) ? "NUMBER" : null;
}
