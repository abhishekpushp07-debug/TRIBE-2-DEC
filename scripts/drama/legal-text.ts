// VD-705.11: what an Indian lawyer reads and signs: the legal clocks, every word that a notice can have, and the steps of an
// order. A clock has its number in the table; all else has the start of the hash of its words, which changes by itself with them.
import { createHash } from "node:crypto";
import { ACTS, PARTS } from "../../apps/api/dist/src/drama/safety/notice-parts.js";
import { APPEAL, type Text, TEXTS } from "../../apps/api/dist/src/drama/safety/notice-texts.js";
import {
  type About,
  type Both,
  RULES,
  THINGS,
  wordsOf,
} from "../../apps/api/dist/src/drama/safety/notice-words.js";

export interface Words {
  notices: Readonly<Record<string, Both<Text>>>;
  steps: readonly string[];
}
export const WORDS: Words = {
  notices: TEXTS,
  steps: [
    "Staff enter an order the moment it comes: what it is about, when it arrived, its number, the officer, the law and the links. Only the thing and the time must be known at once.",
    "The hours of the clock run from the arrival, by the clock of that day. A missing part does not stop them.",
    "The papers of the order go into a closed store, each under the hash of its bytes, so nobody can change one later.",
    "What is missing is named in the case. Five minutes after the entry a person is called about it.",
    "The staff on duty are called after half of the time, after three quarters and 15 minutes before its end, until one of them takes the case.",
    "That person reads the order against its papers and removes what it names, and nothing else.",
    "From then on the page says that the thing is gone for a legal reason, and its copies in the delivery network are deleted. The case counts as proved when the network says that no copy is left.",
    "The creator gets a notice with the day, the thing and the reason: an order by a court or the government.",
    "If the creator appeals, another person checks only whether the order names this thing and was done as it is written. The order itself is changed by the court or the officer alone.",
    "When the order came, was due, was decided and was proved stays with the case, and nobody can change it. The report of the month counts the orders and names what was late.",
  ],
};

const PLAIN: About = {
  rule: "other",
  targetKind: "account",
  drama: null,
  episode: null,
  second: null,
  count: 1,
  createdAt: new Date(0),
  until: null,
  appealUntil: null,
  detail: null,
  left: null,
  level: null,
};
/** What a notice must hold for each form that a word in braces can take. */
const FORMS: Readonly<Record<string, Partial<About>[]>> = {
  it: [
    {},
    ...Object.keys(THINGS).map((targetKind) => ({ targetKind })),
    { targetKind: "drama", drama: "T" },
    { targetKind: "episode", drama: "T", episode: 3 },
    ...Object.keys(PARTS).map((detail) => ({ targetKind: "drama", detail })),
    { targetKind: "episode", count: 3 },
  ],
  why: [
    ...Object.keys(RULES).map((rule) => ({ rule })),
    {},
    { targetKind: "channel", episode: 3, second: 65 },
  ],
  acts: [...Object.keys(ACTS).map((detail) => ({ detail })), {}],
  level: [{ level: "warning" }, { level: "strike" }],
  left: [{}, { left: "creator" }, { left: "violence" }, { level: "warning" }],
};

/** The number of a print: what a signature stands for. */
export const numberOf = (text: string): string => createHash("sha256").update(text).digest("hex");
const part = (title: string, lines: readonly string[]): string =>
  [`${title}, version ${numberOf(lines.join("\n")).slice(0, 8)}`, ...lines, ""].join("\n");
/** `clocks`: one line for each row of the table. No day of today stands in the text, so time alone changes nothing. */
export function legalText(clocks: readonly string[], { notices, steps }: Words): string {
  const said = Object.entries(notices).map(([kind, { en, hi }]) =>
    part(kind, [en.title, en.act, en.next, hi.title, hi.act, hi.next]),
  );
  const filled = Object.entries(FORMS).map(([word, forms]) => {
    const all = forms.map((form) => ({ ...PLAIN, ...form }));
    const lines = all.map(
      (n) => `${wordsOf(n, "en")[word] ?? ""} = ${wordsOf(n, "hi")[word] ?? ""}`,
    );
    return part(`{${word}}`, lines);
  });
  return [
    "# The legal clocks: how soon a report is acknowledged and decided, and the law it comes from",
    ...clocks,
    "",
    "# The notices to a creator: title, what was done, what they can do now; in English and in Hindi",
    ...said,
    "# In place of the last sentence while an appeal is possible or open",
    part(
      "appeal",
      Object.values(APPEAL).flatMap(({ en, hi }) => [en, hi]),
    ),
    "# What stands for the words in braces; {day}, {until} and {last} are dates, {new} is an age rating",
    ...filled,
    "# An order of a court or of the government",
    part("Steps of an order", steps),
  ].join("\n");
}
