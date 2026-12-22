// VD-322.04, .08 and .09: the page behind a share link. The whole page is in the first answer: chat robots read title, cover and
// words from it without a script, and a viewer sees cover and title before anything else arrives. It is the same for everyone.
import { Gone, Page } from "../edge";
import {
  type DramaBody,
  dramaPage,
  type EpisodeBody,
  moreEpisodes,
  sharePage,
} from "../catalogue/pages";
import { inPath } from "../playback/play";
import { data, icon, type Markup, markup, NOTHING, pageText } from "./html";
import { fileNamed } from "./files";
import { web } from "./settings";
import { type Language, say, spoken, type Word } from "./texts";
import type { Address, Episode, Told } from "./told";

/** Where a page lies: the edge gives these addresses to the routes of this folder. */
const linkTo = (code: string): string => `/s/${code}`;
interface Place {
  code: string;
  drama: DramaBody;
  episodes: readonly EpisodeBody[];
  at: number;
  language: Language;
}

function addressOf(play: EpisodeBody["play"]): Address | null {
  if (!play) return null;
  const { base, query, file } = inPath(play);
  return { base, query, file };
}
/** An episode without a code of its own went out a moment ago: the next page has it. */
const named = ({ number, title, share, play }: EpisodeBody): Episode[] =>
  share === null ? [] : [{ number, title, code: share, play: addressOf(play) }];
const told = ({ drama, episodes, at }: Place): Told => ({
  drama: drama.id,
  at,
  free: drama.free_episodes,
  age: drama.age_step,
  episodes: episodes.flatMap(named),
  app: web().app,
});

/** Name and text are the creator's own words, in the language of the drama. */
function wordsOf({ drama, episodes, at, language }: Place): [title: string, text: string] {
  const texts = [episodes.find(({ number }) => number === at)?.synopsis, drama.synopsis];
  const text = texts.find((one) => typeof one === "string" && one !== "") ?? drama.channel.name;
  return [`${drama.title} · ${say("episode", language, at)}`, text];
}
/** The wide picture for links, when one was made (VD-215.08). */
const hasWide = (manifest: unknown): manifest is { share: string } =>
  manifest instanceof Object && "share" in manifest && typeof manifest.share === "string";
/** Else the upright cover. A card in a chat never shows the picture of a UA16 drama. */
function picture({ cover, age_step }: DramaBody): Markup {
  if (!cover?.play || age_step) return NOTHING;
  const { base, file } = cover.play;
  const [name, width, height, card] = hasWide(cover.manifest)
    ? [cover.manifest.share, 1200, 630, "summary_large_image"]
    : [file, 720, 1280, "summary"];
  return markup`<meta property="og:image" content="${base}${name}">
    <meta property="og:image:width" content="${width}">
    <meta property="og:image:height" content="${height}">
    <meta name="twitter:card" content="${card}">`;
}
function head(place: Place): Markup {
  const [title, text] = wordsOf(place);
  const address = web().origin + linkTo(place.code);
  return markup`<link rel="canonical" href="${address}">
    <meta name="description" content="${text}">
    <meta property="og:type" content="video.episode">
    <meta property="og:site_name" content="Tribe">
    <meta property="og:locale" content="${place.drama.language}_IN">
    <meta property="og:title" content="${title}">
    <meta property="og:description" content="${text}">
    <meta property="og:url" content="${address}">
    ${picture(place.drama)}
    <script src="${fileNamed("screen")}" defer></script>`;
}

/** The picture fills a phone, and the height of a computer. */
const SIZES = "(max-aspect-ratio: 9/16) 100vw, 56.25vh";
function coverOf({ cover }: DramaBody): Markup {
  if (!cover?.play) return NOTHING;
  const { base } = cover.play;
  const all = [360, 720].map((width) => `${base}${width}.jpg ${width}w`).join(", ");
  return markup`<img id="cover" src="${base}360.jpg" srcset="${all}" sizes="${SIZES}" alt="" fetchpriority="high">`;
}
const film = (drama: DramaBody, word: (name: Word) => string): Markup => markup`
  <div class="film">
    ${coverOf(drama)}
    <video id="video" playsinline preload="none" crossorigin="anonymous" tabindex="-1" aria-label="${drama.title}"></video>
    <a class="start" id="start" href="#old" data-name="play" aria-label="${word("play")}">${icon("play")}</a>
    <p class="wait" id="wait" role="status" data-say="waiting" hidden>${word("waiting")}</p>
    <section class="card" id="card" role="dialog" aria-labelledby="reason" tabindex="-1" hidden></section>
  </div>`;
const bar = (word: (name: Word) => string): Markup => markup`
  <div class="bar" id="bar" role="group" data-name="player" aria-label="${word("player")}" hidden>
    <button id="toggle" data-name="resume" aria-label="${word("resume")}">${icon("play")}${icon("pause")}</button>
    <input id="seek" type="range" min="0" max="1" step="1" value="0" data-name="place" aria-label="${word("place")}">
    <button id="captions" data-name="captions" aria-label="${word("captions")}" aria-pressed="false" hidden>${icon("captions")}</button>
    <button id="next" data-name="next" aria-label="${word("next")}">${icon("next")}</button>
  </div>`;
function stage({ drama, at, language }: Place): Markup {
  const word = (name: Word) => say(name, language, at);
  return markup`<main class="stage" id="stage">
    ${film(drama, word)}
    <header class="top">
      <a class="mark" href="/">Tribe</a>
      <a class="pill" id="app" data-say="app" hidden>${word("app")}</a>
      <button class="pill" id="other" data-say="other" hidden>${word("other")}</button>
    </header>
    <div class="strip">
      <h1>${drama.title}</h1>
      <p id="line">${word("episode")}</p>
      ${bar(word)}
    </div>
  </main>`;
}

const row =
  ({ drama, at, language }: Place) =>
  ({ number, title, share }: EpisodeBody): Markup => {
    if (share === null) return NOTHING;
    const mark = number <= drama.free_episodes ? "free" : "behindLock";
    const here = number === at ? markup` aria-current="page"` : NOTHING;
    const sign = mark === "free" ? NOTHING : icon("lock");
    return markup`<li><a href="${linkTo(share)}" data-number="${number}"${here}>
      <span>${number}</span><span>${title}</span>${sign}<span class="muted" data-say="${mark}">${say(mark, language)}</span></a></li>`;
  };
function list(place: Place): Markup {
  const { drama, episodes, language } = place;
  const label = markup` · <span data-say="madeWithAi">${say("madeWithAi", language)}</span>`;
  return markup`<details class="sheet" id="list">
    <summary data-say="episodes">${say("episodes", language)}</summary>
    <p>${drama.synopsis}</p>
    <p class="muted">${drama.channel.name}${drama.ai_made ? label : NOTHING}</p>
    <ol>${episodes.map(row(place))}</ol>
  </details>`;
}
/** What a browser shows that runs no script, or one so old that ours does not start: then the play sign leads to the note. */
function notes({ code, language }: Place): Markup {
  const note = (word: "scripts" | "old") => markup`<section class="notice note" id="${word}">
    <p>${say(word, language)}</p><a class="pill main" href="${linkTo(code)}">${say("reload", language)}</a>
  </section>`;
  return markup`<noscript>${note("scripts")}</noscript>${note("old")}`;
}

function written(place: Place): string {
  const [title] = wordsOf(place);
  const body = markup`<div class="watch">${stage(place)}${list(place)}</div>${notes(place)}${data("told", told(place))}`;
  return pageText({ title: `${title} – Tribe`, language: place.language, head: head(place), body });
}

/** The page of a drama brings its first 50 episodes. A link to a later one needs the page that has it. */
async function around(drama: DramaBody, at: number): Promise<readonly EpisodeBody[]> {
  if (drama.episodes.some(({ number }) => number === at)) return drama.episodes;
  const more = await moreEpisodes(drama.id, at - 1);
  return more === null || more instanceof Gone ? drama.episodes : more.body.episodes;
}
/** One page for one code; null for a code nobody made, or whose drama never went out. */
export async function watchPage(code: string): Promise<Page | null> {
  const share = await sharePage(code);
  if (share === null || share instanceof Gone) return share;
  const page = await dramaPage(share.body.drama_id);
  if (page === null || page instanceof Gone) return page;
  const { body: drama, about, until } = page;
  const at = share.body.episode?.number ?? 1;
  const episodes = await around(drama, at);
  const text = written({ code, drama, episodes, at, language: spoken(drama.language) });
  return new Page(text, { about, until: Number.isFinite(until) ? new Date(until) : null });
}
