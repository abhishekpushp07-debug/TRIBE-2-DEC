// VD-913.01: the sentence that answers whether people can watch, and the nine figures under it.
import type { Played } from "../../../../scripts/drama/outside-play.ts";
import { button, el, type Elem, write } from "./dom.ts";
import { clock, inSeconds, type Name, NAMES, span, tileOf, verdictOf } from "./figures.ts";
import { type Drawn, isDrawn } from "./line.ts";
import type { Part, Scene } from "./scene.ts";
import type { Texts } from "./texts.ts";

/** The watcher tries every thirty seconds; a try older than this says nothing about now. */
const TRY_FRESH_MS = 120_000;
function freshTry({ outside, now }: Scene): Played | null {
  const played = outside?.played ?? null;
  return played !== null && now - Date.parse(played.at) < TRY_FRESH_MS ? played : null;
}
function trySays(played: Played | null, { t, now }: Scene): string {
  if (played === null) return t.outside.none;
  const age = `${span((now - Date.parse(played.at)) / 1000, t)} ${t.ago}`;
  if (!played.video) return `${t.outside.fails} · ${age}`;
  const begins = played.api ? t.outside.plays : t.outside.cached;
  return `${begins}: ${inSeconds(played.ms, t)} · ${age}`;
}
/** What stands here instead of the present, and how old it is. */
function awaySays({ t, picture, outside, now }: Scene): string {
  const said = [t.down];
  if (picture !== null) {
    const at = Date.parse(picture.now);
    said.push(`${t.pictureOf} ${clock(at, now)}, ${span((now - at) / 1000, t)} ${t.ago}.`);
  }
  if (outside === null) said.push(t.dark);
  return said.join(" ");
}

function boxOf(t: Texts, name: Name, choose: (measure: Drawn) => void): Part {
  const [level, value, detail, age] = [el("em"), el("strong"), el("span"), el("small")];
  const inside = [el("span", {}, t.figures[name]), level, value, detail, age];
  const node = isDrawn(name)
    ? button(
        `tile:${name}`,
        () => {
          choose(name);
        },
        ...inside,
      )
    : el("div", {}, ...inside);
  node.setAttribute("data-figure", name);
  const draw = (scene: Scene): void => {
    const { picture, now, source, measure } = scene;
    if (picture === null) return;
    const moment = source === "api" ? now : Date.parse(picture.now);
    const tile = tileOf(picture, name, { t, now, moment });
    node.setAttribute("data-level", tile.level);
    if (isDrawn(name)) node.setAttribute("aria-pressed", String(name === measure));
    write(level, t.levels[tile.level]);
    write(value, tile.value);
    write(detail, tile.detail);
    write(age, tile.age);
  };
  return { node, draw };
}

export function topOf(t: Texts, choose: (measure: Drawn) => void): Part {
  const verdict = el("h1", { role: "status" });
  const away = el("p", { class: "away", role: "alert" });
  const outside = el("p", { class: "outside" });
  const boxes = NAMES.map((name) => boxOf(t, name, choose));
  const tiles = el("div", { class: "tiles" }, ...boxes.map(({ node }): Elem => node));
  const draw = (scene: Scene): void => {
    const { picture, now, source } = scene;
    const played = freshTry(scene);
    const ofNow = source === "api" ? picture : null;
    const kind = verdictOf(ofNow, { t, now, moment: now }, played);
    verdict.setAttribute("data-verdict", kind);
    write(verdict, t.verdict[kind]);
    write(outside, trySays(played, scene));
    away.hidden = source === "api";
    write(away, source === "api" ? "" : awaySays(scene));
    tiles.hidden = picture === null;
    tiles.setAttribute("data-source", source);
    for (const box of boxes) box.draw(scene);
  };
  return { node: el("section", { class: "top" }, verdict, away, outside, tiles), draw };
}
