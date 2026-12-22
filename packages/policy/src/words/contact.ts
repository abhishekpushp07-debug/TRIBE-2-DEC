// VD-223.09. A way to reach somebody outside of Tribe, however it is spread out: a link, a phone number also in words, a pay
// address. Comments ask signOf alone; a title, a text or a name asks this.
import { legible, normal, signOf, typed } from "./api.ts";

export type Contact = "LINK" | "NUMBER" | "UPI";

const END = "(?![\\p{L}\\p{N}])";
const START = "(?<![\\p{L}\\p{N}'’])";
const DOT = "(?:\\s*(?:\\.|\\(\\s*dot\\s*\\))\\s*|\\s+(?:dot|डॉट|डाट)\\s+)";
// Short addresses that everybody knows, with spaces wherever; any other name needs an ending that is no word, or ends the text.
const HOST = new RegExp(
  `${START}(?:t|wa|telegram|signal|bit|tinyurl|youtu|goo|linktr|cutt|rb|fb|insta\\s*gram|facebook|youtube)${DOT}(?:me|ly|be|gl|ee|gy|to|com)${END}` +
    `|[\\p{L}\\p{M}\\p{N}]${DOT}(?:com|net|org|xyz|कॉम)${END}|\\s\\.\\s+(?:in|shop|site|online|live|app|info|vip|bet|link|club|store)\\s*(?:/|$)`,
  "u",
);

// The names behind the @ of a pay address. Written out as "at", only those count that are no name of a bank.
const PSP = "ok(?:axis|hdfcbank|icici|sbi)|paytm|ybl|ibl|axl|upi|apl|yapl|rapl";
const BANKS = `${PSP}|pt(?:sbi|hdfc|axis|yes)|fbl|jio|jupiteraxis|freecharge|sbi|icici|hdfcbank|axisbank|kotak|idfcbank|indus|postbank|barodampay|wa(?:icici|hdfcbank|sbi|axis)|superyes|naviaxis|federal|yesbank|unionbank|cnrb|pnb|boi|slice|airtel`;
const PAY = new RegExp(
  `[\\p{L}\\p{M}\\p{N}]\\s*(?:@\\s*(?:${BANKS})|(?:\\(\\s*at\\s*\\)|\\sat\\s)\\s*(?:${PSP}))${END}`,
  "u",
);

const NAMES =
  "zero shunya sifar शून्य जीरो|one ek एक|two do दो|three teen tin तीन|four char चार|five paanch panch पाँच पांच|" +
  "six chhe chhah chhai छह छः छे छै|seven saat सात|eight aath आठ|nine nau नौ";
const DIGITS = new Map(
  NAMES.split("|").flatMap((names, digit) =>
    names.split(" ").map((name) => [normal(name), String(digit)] as const),
  ),
);
const TIMES = new Map([
  ["double", 2],
  ["dabal", 2],
  ["triple", 3],
]);

interface Run {
  digits: string;
  /** How many of them were written as words. */
  words: number;
}
/** Every row of digits, read aloud or not, with nothing between them but spaces and signs. */
function runs(text: string): Run[] {
  const found: Run[] = [];
  let [run, times]: [Run, number] = [{ digits: "", words: 0 }, 1];
  for (const token of text.match(/\d+|[\p{L}\p{M}]+/gu) ?? []) {
    const [digit, more] = [DIGITS.get(normal(token)), TIMES.get(token)];
    if (/^\d/u.test(token)) run.digits += token;
    else if (digit !== undefined)
      run = { digits: run.digits + digit.repeat(times), words: run.words + 1 };
    else if (more === undefined) {
      found.push(run);
      run = { digits: "", words: 0 };
    }
    times = more ?? 1;
  }
  return [...found, run];
}
/** One step up each time, as children count. */
const counts = (digits: string): boolean =>
  Array.from(digits.slice(1)).every((digit, i) => Number(digit) - Number(digits[i]) === 1);
/** A row in words is a number when it begins as a mobile number of India does, or is too long to be anything else. */
const isNumber = ({ digits, words }: Run): boolean =>
  words > 0 && !counts(digits) && /^[6-9]\d\d|^\d{6}/u.test(digits);

export function contactOf(text: string): Contact | null {
  const [, joined] = typed(text);
  const clean = legible(text).replace(/(?<=\d)o(?=\d)/gu, "0");
  if (PAY.test(clean)) return "UPI";
  if (HOST.test(clean) || signOf(text) === "LINK" || /\bhttps?/u.test(joined)) return "LINK";
  return signOf(clean) !== null || runs(clean).some(isNumber) ? "NUMBER" : null;
}
