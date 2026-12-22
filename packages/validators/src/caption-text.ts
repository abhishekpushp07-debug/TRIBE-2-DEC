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
const PIECE = /<(script|style)\b[^>]*>.*?<\/\1\s*>|\{\\[^}]*\}/gisu;
/** A mark opens with a letter or a time: "2 < 3" and "<3" are none. */
const MARK = /<(\/?)([a-z]+|\d\d:\d\d)\b[^>]*>/giu;

/** One caption as it is kept: no empty rows, and no marks but `<b>` and `<i>`. One that is too long is not read. */
export function captionText(raw: string): string {
  if (raw.length > LETTERS) return raw;
  return raw
    .replace(SIGN, (sign) => NAMED[sign] ?? sign)
    .replace(PIECE, "")
    .replace(MARK, (_mark, slash: string, name: string) =>
      /^[bi]$/iu.test(name) ? `<${slash}${name.toLowerCase()}>` : "",
    )
    .split(/\r\n|\r|\n/u)
    .map((row) => row.trim())
    .filter((row) => captionWords(row).trim() !== "")
    .join("\n");
}
/** The words alone, for whoever reads them and does not show them. */
export const captionWords = (text: string): string => text.replace(/<\/?[bi]>/gu, "");
