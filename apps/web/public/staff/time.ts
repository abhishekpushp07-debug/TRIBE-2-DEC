// VD-913.10: the line of the chosen figure, and under it what happened in that time: releases, settings, alerts, big episodes.
import type {
  ReadLiveAnswer,
  ReadLiveMark,
} from "../../../../packages/contracts/src/client.gen.ts";
import { button, el, type Elem, type Inside, redraw } from "./dom.ts";
import { clock, digits, inSeconds, percent } from "./figures.ts";
import { type Drawn, groupsOf, HIGH, lineOf, WIDE } from "./line.ts";
import type { Part, Range, Scene } from "./scene.ts";
import type { Texts } from "./texts.ts";

const RANGES: readonly Range[] = ["hour", "fortnight", "year"];

function amount(name: Drawn, value: number, t: Texts): string {
  if (name === "viewers") return digits(value);
  return name === "start_p95" ? inSeconds(value, t) : percent(value);
}
/** The line between its highest and its lowest value. */
function figureFor(picture: ReadLiveAnswer, measure: Drawn, t: Texts): Elem {
  const { path, low, high } = lineOf(picture, measure);
  const [top, floor] = [high, low].map((value) => el("small", {}, amount(measure, value, t)));
  const box = {
    viewBox: `0 0 ${WIDE} ${HIGH}`,
    preserveAspectRatio: "none",
    "aria-hidden": "true",
  };
  const bands = groupsOf(picture).map(({ from, to }) =>
    el("svg:rect", { x: String(from), y: "0", width: String(to - from + 2), height: String(HIGH) }),
  );
  return el("figure", {}, top, el("svg:svg", box, ...bands, el("svg:path", { d: path })), floor);
}
const timeOfDay = (at: number, now: number) => el("time", {}, clock(at, now));

function markLine(t: Texts, { at, kind, what, who }: ReadLiveMark, now: number): Elem {
  const kindName = Object.entries(t.kinds).find(([key]) => key === kind)?.[1] ?? kind;
  const said = `${kindName}: ${what} · ${t.by} ${who}`;
  return el("li", {}, timeOfDay(Date.parse(at), now), " ", said);
}
/** Marks close to each other are one line with their number; pressed, it tells them all. */
function markGroup(t: Texts, marks: readonly ReadLiveMark[], now: number): Elem[] {
  const lines = marks.toReversed().map((mark) => markLine(t, mark, now));
  const [first, last] = [marks[0], marks.at(-1)];
  if (first === undefined || last === undefined || marks.length === 1) return lines;
  const [from, to] = [clock(Date.parse(first.at), now), clock(Date.parse(last.at), now)];
  const head = el("summary", {}, el("b", {}, digits(marks.length)), ` ${from} – ${to}`);
  const all = el("details", { "data-key": `marks:${first.at}` }, head, el("ul", {}, ...lines));
  return [el("li", {}, all)];
}
function marksOf(t: Texts, picture: ReadLiveAnswer): Inside[] {
  const now = Date.parse(picture.now);
  const groups = groupsOf(picture).toReversed();
  if (groups.length === 0) return [];
  const items = groups.flatMap(({ marks }) => markGroup(t, marks, now));
  return [el("h3", {}, t.marks), el("ul", { class: "marks" }, ...items)];
}

function peakSays(t: Texts, picture: ReadLiveAnswer, measure: Drawn): string {
  const { peak } = lineOf(picture, measure);
  if (peak === undefined) return t.details.nothing;
  const word = measure === "viewers" ? t.most : t.worst;
  return `${word}: ${amount(measure, peak.value, t)}, ${clock(peak.at, Date.parse(picture.now))}`;
}
function rangeButtons(t: Texts, now: string, choose: (range: Range) => void): Elem {
  const buttons = RANGES.map((range) => {
    const act = () => {
      choose(range);
    };
    const one = button(`range:${range}`, act, t.ranges[range]);
    one.setAttribute("aria-pressed", String(range === now));
    return one;
  });
  return el("div", { class: "ranges" }, ...buttons);
}

export function timeOf(t: Texts, choose: (range: Range) => void): Part {
  const node = el("section", { class: "time" });
  const draw = ({ picture, measure }: Scene): void => {
    node.hidden = picture === null;
    if (picture === null) return;
    const { range, line, marks } = picture;
    redraw(node, [measure, range, line, marks], () => [
      el("h2", {}, `${t.line}: ${t.figures[measure]}`),
      rangeButtons(t, range, choose),
      figureFor(picture, measure, t),
      el("p", {}, peakSays(t, picture, measure)),
      ...marksOf(t, picture),
    ]);
  };
  return { node, draw };
}
