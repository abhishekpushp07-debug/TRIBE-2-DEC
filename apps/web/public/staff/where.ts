// VD-913.04: from a bad figure to the group it comes from: one press on the group that stands out, one more inside it.
import type { SplitLiveRow } from "../../../../packages/contracts/src/client.gen.ts";
import { button, el, type Elem, type Inside, redraw } from "./dom.ts";
import { digits, percent } from "./figures.ts";
import type { Chosen, Part, Scene } from "./scene.ts";
import { isMeasure, type Measure, shareOf, standOuts, wholeOf } from "./splits.ts";
import type { Texts } from "./texts.ts";

type GoInto = (inside: readonly Chosen[]) => void;
interface Sight {
  t: Texts;
  measure: Measure;
  rows: readonly SplitLiveRow[];
  inside: readonly Chosen[];
  goInto: GoInto;
}
const keyOf = ({ way, value }: SplitLiveRow) => `${way}:${value}`;
const wayName = ({ ways }: Texts, way: string) =>
  Object.entries(ways).find(([key]) => key === way)?.[1] ?? way;
const nameOf = (t: Texts, { value, title }: SplitLiveRow) =>
  value === "other" ? t.rest : (title ?? value);

/** The way back: everyone, then each chosen group. The last one is what the fault is called. */
function pathOf({ t, inside, goInto }: Sight): Elem {
  const steps = [{ key: "", name: t.everyone }, ...inside].map(({ key, name }, i) => {
    const step = button(
      `step:${key}`,
      () => {
        goInto(inside.slice(0, i));
      },
      name,
    );
    if (i === inside.length) step.setAttribute("aria-current", "true");
    return el("li", {}, step);
  });
  return el("ol", { class: "path" }, ...steps);
}
/** The row of the chosen group: everybody in the answer, or the one group inside it. */
function chosenRow({ rows, inside }: Sight): SplitLiveRow | undefined {
  const [, second] = inside;
  return second === undefined ? wholeOf(rows) : rows.find((row) => keyOf(row) === second.key);
}
const factsOf = ({ t, measure, rows }: Sight, row: SplitLiveRow) =>
  `${percent(shareOf(rows, row, measure))} ${t.rates[measure]} · ${digits(row.people)} ${t.people}`;

function groupButton(sight: Sight, row: SplitLiveRow, facts: string): Elem {
  const { t, inside, goInto } = sight;
  const name = `${wayName(t, row.way)}: ${nameOf(t, row)}`;
  const inner = [el("b", {}, name), el("span", {}, facts)];
  const chosen = { key: keyOf(row), name };
  return button(
    `group:${chosen.key}`,
    () => {
      goInto([...inside, chosen]);
    },
    ...inner,
  );
}
function standing(sight: Sight): Inside[] {
  const { t, rows, measure } = sight;
  const found = standOuts(rows, measure);
  if (found.length === 0) return measure === "viewers" ? [] : [el("p", {}, t.even)];
  const items = found.map(({ row, here, others }) => {
    const facts = `${percent(here)} ${t.rates[measure]} · ${t.others} ${percent(others)}`;
    return el("li", {}, groupButton(sight, row, facts));
  });
  return [el("h3", {}, t.standsOut), el("ul", { class: "found" }, ...items)];
}
/** Every group of each way, folded away. */
function allGroups(sight: Sight): Elem[] {
  const { t, rows } = sight;
  const ways = Map.groupBy(
    rows.filter(({ way }) => way !== "all"),
    ({ way }) => way,
  );
  return [...ways].map(([way, group]) => {
    const items = group.map((row) => {
      const facts = factsOf(sight, row);
      if (row.value === "other") return el("li", {}, el("b", {}, t.rest), el("span", {}, facts));
      return el("li", {}, groupButton(sight, row, facts));
    });
    return el(
      "details",
      { "data-key": `way:${way}` },
      el("summary", {}, wayName(t, way)),
      el("ul", {}, ...items),
    );
  });
}
function contentOf(sight: Sight): Inside[] {
  const { t, rows, inside } = sight;
  const row = chosenRow(sight);
  const head = [el("h2", {}, t.splits), pathOf(sight)];
  if (row === undefined) return [...head, el("p", {}, rows.length === 0 ? t.noSplit : t.small)];
  const facts = el("p", { class: "facts" }, factsOf(sight, row));
  if (inside.length === 2) return [...head, facts];
  const ways = el("div", { class: "ways" }, ...allGroups(sight));
  return [...head, facts, ...standing(sight), ways, el("p", {}, t.small)];
}

export function whereOf(t: Texts, goInto: GoInto): Part {
  const node = el("section", { class: "where" });
  const draw = ({ source, measure, split, inside }: Scene): void => {
    node.hidden = source === "away" || split === null || !isMeasure(measure);
    // The answer for a group that was just chosen is on its way: until then the last one stays.
    if (!isMeasure(measure) || split?.inside !== (inside[0]?.key ?? "")) return;
    const sight = { t, measure, rows: split.rows, inside, goInto };
    redraw(node, [measure, split, inside], () => contentOf(sight));
  };
  return { node, draw };
}
