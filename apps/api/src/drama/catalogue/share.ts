// VD-120 (plan 07): what a sent link leads to: one answer for our apps, and one page from whose head WhatsApp, Telegram,
// Facebook, X and Google make their preview. No script runs in it, and a creator's words are only ever text.
import { Gone, Page } from "../edge";
import { coverPlay } from "../playback/play";
import { type Picture, type Target, shown, targetOf } from "./pages";

const answer = ({ drama_id, title, channel, cover, episode, rating }: Target): object => ({
  drama_id,
  title,
  channel,
  cover: shown(drama_id, cover, rating),
  episode,
});

/** `free` is the number of the last free episode; 500 is the most a drama can have. */
const WORDS = {
  hi: {
    episode: "एपिसोड",
    all: "सभी एपिसोड मुफ़्त हैं",
    first: (free: number) => `पहले ${free} एपिसोड मुफ़्त हैं`,
    locked: (number: number, free: number) => `एपिसोड ${number} बंद है, 1 से ${free} मुफ़्त हैं`,
  },
  en: {
    episode: "Episode",
    all: "All episodes are free",
    first: (free: number) => `The first ${free} episodes are free`,
    locked: (number: number, free: number) => `Episode ${number} is locked, 1 to ${free} are free`,
  },
};
type Words = (typeof WORDS)["en"];

function freeLine({ episode, free_episodes: free }: Target, words: Words): string {
  if (free === 500) return words.all;
  return episode?.free === false ? words.locked(episode.number, free) : words.first(free);
}

const SIGNS: Readonly<Record<string, string>> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};
/** As text on one line: no sign of it opens a tag or ends an attribute. */
const text = (words: string): string =>
  words.replaceAll(/\s+/gu, " ").replaceAll(/[&<>"']/gu, (sign) => SIGNS[sign] ?? sign);
const joined = (...parts: string[]): string => text(parts.filter(Boolean).join(" · "));

const TALL: Picture = { file: "1080.jpg", w: 1080, h: 1920 };
/** Those that the cover names for previews, the wide one first, or else its largest size. None for a UA16 drama: a chat shows
 * a picture to everybody in it (ruling 3). */
function images({ drama_id, cover, rating }: Target): string {
  const play = cover && coverPlay(drama_id, cover.package, rating);
  if (!play) return '<meta name="twitter:card" content="summary">';
  const tags = (cover.manifest.share ?? [TALL]).map(
    ({ file, w, h }) => `<meta property="og:image" content="${text(play.base + file)}">
<meta property="og:image:width" content="${w}">
<meta property="og:image:height" content="${h}">`,
  );
  return ['<meta name="twitter:card" content="summary_large_image">', ...tags].join("\n");
}

function preview(target: Target): string {
  const { title, episode, synopsis, language, listed } = target;
  const words = language === "hi" ? WORDS.hi : WORDS.en;
  const number = episode ? `${words.episode} ${episode.number}` : "";
  const part = [number, episode?.title].filter(Boolean).join(": ");
  const name = joined(title, part);
  const about = joined(freeLine(target, words), synopsis);
  return `<!doctype html>
<html lang="${language}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<title>${name}</title>
<meta name="description" content="${about}">
<meta name="robots" content="${listed ? "max-image-preview:large" : "noindex"}">
<meta property="og:title" content="${name}">
<meta property="og:description" content="${about}">
${images(target)}
</head>
<body>
<h1 dir="auto">${text(title)}</h1>
${part && `<p dir="auto">${text(part)}</p>`}
<p dir="auto">${about}</p>
</body>
</html>
`;
}

type Shape = (target: Target) => object | string;
async function made(code: string, shape: Shape): Promise<Page | null> {
  const target = await targetOf(code);
  if (target === null || target instanceof Gone) return target;
  return new Page(shape(target), { about: [target.drama_id, target.channel.id] });
}
export const sharePage = (code: string): Promise<Page | null> => made(code, answer);
export const previewPage = (code: string): Promise<Page | null> => made(code, preview);
