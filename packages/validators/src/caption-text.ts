// VD-217.05. What may stand in a caption: words, bold and italic. Scripts, links, places and styles of every kind go.
/** Letters of one caption, with everything that is written around them. */
export const LETTERS = 1000;
/** A sign that stands for a lost letter, belongs to one font alone, or is no letter in any language. */
export const LOST = /(?![\t\r\n])[\p{Cc}\p{Cs}\p{Co}\uFFFD]/u;
const NAMED: Readonly<Record<string, string>> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&apos;": "'",
  "&#39;": "'",
  "&nbsp;": "\u00A0",
};
const SIGN = /&(?:amp|lt|gt|quot|apos|#39|nbsp);/gu;
/** Pieces that hold no words of the caption: a script or a style with all that is in it, and an old player's {\an8}. */
const PIECE = /<(script|style)\b[^<>]*>(?:(?!<\/?\1\b).)*<\/\1\s*>|\{\\[^{}]*\}/gisu;
/** What stands behind the "<" of a mark: at once its name or a time. "2 < 3" and "<3" are none. */
const MARK = /^(\/?)([a-z][^\s<>/.]*|\d\d:\d\d)[^<>]*>/iu;
/** Bold and italic stay, a break is a new row, and of every other mark nothing is left. */
function left([, slash = "", called = ""]: RegExpExecArray): string {
  const name = called.toLowerCase();
  if (name === "br") return "\n";
  return name === "b" || name === "i" ? `<${slash}${name}>` : "";
}
/** The text without its marks. It is read from its end, so what stands around a mark that went can never become a new one. */
function unmarked(text: string): string {
  const [first = "", ...pieces] = text.split("<");
  const done: string[] = [];
  let next = "";
  for (const piece of pieces.toReversed()) {
    const behind = piece + next;
    const mark = MARK.exec(behind);
    if (!mark) done.push(`<${behind}`);
    next = mark ? left(mark) + behind.slice(mark[0].length) : "";
  }
  return first + next + done.toReversed().join("");
}

/** One caption as it is kept: no empty rows, and no marks but `<b>` and `<i>`. One that is too long is not read. */
export function captionText(raw: string): string {
  if (raw.length > LETTERS) return raw;
  const text = raw.replace(SIGN, (sign) => NAMED[sign] ?? sign).replace(PIECE, "");
  return unmarked(text)
    .split(/\r\n|\r|\n/u)
    .map((row) => row.trim())
    .filter((row) => captionWords(row).trim() !== "")
    .join("\n");
}
/** The words alone, for whoever reads them and does not show them. */
export const captionWords = (text: string): string => text.replace(/<\/?[bi]>/gu, "");
