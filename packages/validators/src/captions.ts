// VD-217. A caption file, SubRip or WebVTT, as one list of lines: read whole, or refused with its first bad row and one
// reason. A mended line obeys the same rules, so nothing can be saved by hand that a file could not bring.
import { z } from "zod";
import { captionText, LETTERS, LOST } from "./caption-text";

export interface CaptionLine {
  start_ms: number;
  end_ms: number;
  /** Rows of plain text. `<b>` and `<i>` with their ends are marks; every other sign stands for itself. */
  text: string;
}
export const CAPTION_BYTES = 1024 ** 2;
const LINES = 5000;
/** Players show a line a frame early or late anyway: less than this is no fault of the file. */
const SLACK_MS = 100;

export type CaptionFault =
  | "NOT_UTF8"
  | "EMPTY"
  | "NOT_CAPTIONS"
  | "TOO_MANY_LINES"
  | "LINE_TOO_LONG"
  | "NO_TIME"
  | "BAD_TIME"
  | "NO_GAP"
  | "NO_TEXT"
  | "ENDS_BEFORE_START"
  | "OVERLAP"
  | "PAST_END"
  | "NO_LINE";
const LIMITS: Partial<Record<CaptionFault, number>> = {
  TOO_MANY_LINES: LINES,
  LINE_TOO_LONG: LETTERS,
};
/** Both count from 1: a row of the file, and the number of a caption. */
type Where = { line: number } | { caption: number };
export class BrokenCaptions extends Error {
  override name = "BrokenCaptions";
  readonly fault: object;
  constructor(reason: CaptionFault, where: Where) {
    super(reason);
    this.fault = { reason, ...where, limit: LIMITS[reason] };
  }
}

interface Place {
  line: CaptionLine;
  before: CaptionLine | undefined;
  /** The length of the video in ms. */
  end: number;
}
const RULES: readonly [CaptionFault, (place: Place) => boolean][] = [
  ["LINE_TOO_LONG", ({ line }) => line.text.length > LETTERS],
  ["NO_TEXT", ({ line }) => line.text === ""],
  ["ENDS_BEFORE_START", ({ line }) => line.end_ms <= line.start_ms],
  ["OVERLAP", ({ line, before }) => line.start_ms <= (before?.end_ms ?? 0) - SLACK_MS],
  ["PAST_END", ({ line, end }) => line.start_ms >= end || line.end_ms >= end + SLACK_MS],
];
const faultOf = (place: Place): CaptionFault | undefined =>
  RULES.find(([, breaks]) => breaks(place))?.[0];
/** For lines that were mended by hand. Throws the first fault. */
export function checkCaptions(lines: readonly CaptionLine[], end: number): void {
  for (const [index, line] of lines.entries()) {
    const fault = faultOf({ line, before: lines[index - 1], end });
    if (fault) throw new BrokenCaptions(fault, { caption: index + 1 });
  }
}

const Change = z
  .strictObject({
    number: z.int().min(1).max(LINES),
    text: z
      .string()
      .refine((text) => !LOST.test(text))
      .optional(),
    start_ms: z.int().min(0).optional(),
    end_ms: z.int().min(0).optional(),
  })
  .refine((change) => Object.keys(change).length > 1);
/** Some lines of the newest version, by their number, or an older version whole. */
export const CaptionMend = z.union([
  z.strictObject({ lines: z.array(Change).min(1).max(200) }),
  z.strictObject({ version: z.int().min(1) }),
]);
/** The same lines with these changes. They are not checked yet. */
export function mendCaptions(
  lines: readonly CaptionLine[],
  changes: readonly z.infer<typeof Change>[],
): CaptionLine[] {
  const mended = [...lines];
  for (const { number, text, start_ms, end_ms } of changes) {
    const line = mended[number - 1];
    if (!line) throw new BrokenCaptions("NO_LINE", { caption: number });
    mended[number - 1] = {
      start_ms: start_ms ?? line.start_ms,
      end_ms: end_ms ?? line.end_ms,
      text: text === undefined ? line.text : captionText(text),
    };
  }
  return mended;
}

const ARROW = "-->";
const TIME = String.raw`(?:(\d{1,3}):)?([0-5]\d):([0-5]\d)[.,](\d{3})`;
/** What stands behind the times is a place on the screen, and there every viewer decides. */
const TIMES = new RegExp(String.raw`^\s*${TIME}\s*${ARROW}\s*${TIME}(?:\s.*)?$`, "u");
type Parts = readonly (string | undefined)[];
const msOf = ([hours = "0", minutes, seconds, ms]: Parts): number =>
  ((Number(hours) * 60 + Number(minutes)) * 60 + Number(seconds)) * 1000 + Number(ms);

/** Rows that stand together, and the row of the file where they begin. */
interface Block {
  from: number;
  rows: string[];
}
function blocksOf(rows: readonly string[]): Block[] {
  const blocks: Block[] = [];
  let open = false;
  for (const [index, row] of rows.entries()) {
    const blank = row.trim() === "";
    if (!blank && !open) blocks.push({ from: index + 1, rows: [] });
    if (!blank) blocks.at(-1)?.rows.push(row);
    open = !blank;
  }
  return blocks;
}

const NUMBER = /^\s*\d+\s*$/u;
/** One caption: a number or a name if it has one, its times, its text. `row` is the row of the times. */
function captionOf({ from, rows }: Block): { row: number; line: CaptionLine } {
  const [first = "", second] = rows;
  const at = rows.slice(0, 2).findIndex((one) => /-->|\d:\d/u.test(one));
  if (at < 0) {
    const missing = NUMBER.test(first) && second !== undefined ? from + 1 : from;
    throw new BrokenCaptions("NO_TIME", { line: missing });
  }
  const row = from + at;
  const times = TIMES.exec(rows[at] ?? "");
  if (!times) throw new BrokenCaptions("BAD_TIME", { line: row });
  const text = rows.slice(at + 1);
  const refuse = (reason: CaptionFault, bad: (one: string) => boolean) => {
    const index = text.findIndex(bad);
    if (index >= 0) throw new BrokenCaptions(reason, { line: row + 1 + index });
  };
  refuse("NO_GAP", (one) => one.includes(ARROW));
  refuse("LINE_TOO_LONG", (one) => one.length > LETTERS);
  const [start_ms, end_ms] = [msOf(times.slice(1, 5)), msOf(times.slice(5))];
  return { row, line: { start_ms, end_ms, text: captionText(text.join("\n")) } };
}

const NO_CAPTION = /^(?:NOTE|STYLE|REGION)(?:\s|$)/u;
/** The captions of a WebVTT file. Its head, its notes and its styles stay behind. */
function webVtt([head, ...rest]: Block[]): Block[] {
  const early = head?.rows.findIndex((row) => row.includes(ARROW)) ?? -1;
  if (early >= 0) throw new BrokenCaptions("NO_GAP", { line: early + 1 });
  return rest.filter(({ rows }) => !NO_CAPTION.test(rows[0] ?? ""));
}
const ROW_END = /\r\n|\r|\n/u;
/** The captions of a file of either kind, still unread. */
function split(file: string): Block[] {
  const parts = file.split(ARROW, LINES + 2);
  if (parts.length === LINES + 2) {
    const before = parts.slice(0, -1).join(ARROW).split(ROW_END);
    throw new BrokenCaptions("TOO_MANY_LINES", { line: before.length });
  }
  const blocks = blocksOf(file.split(ROW_END));
  const found = file.startsWith("WEBVTT") ? webVtt(blocks) : blocks;
  if (found.length === 0) throw new BrokenCaptions("EMPTY", { line: 1 });
  if (parts.length === 1) throw new BrokenCaptions("NOT_CAPTIONS", { line: 1 });
  return found;
}

/** The lines of a file for a video that ends at `end` ms, whatever the rows of the file end with. Throws its first fault. */
export function readCaptions(file: string, end: number): CaptionLine[] {
  const lines: CaptionLine[] = [];
  for (const block of split(file)) {
    const { row, line } = captionOf(block);
    const fault = faultOf({ line, before: lines.at(-1), end });
    if (fault) throw new BrokenCaptions(fault, { line: row });
    lines.push(line);
  }
  return lines;
}
