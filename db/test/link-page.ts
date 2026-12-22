// The page behind a sent link as its readers see it: who they are, a drama's cover for them, and what they take from the page.
import { type Stage, only } from "./drama.ts";

/** The names under which these readers ask for a page (December 2026). */
export const READERS = [
  "WhatsApp/2.24.25.78 A",
  "TelegramBot (like TwitterBot)",
  "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)",
  "Twitterbot/1.0",
  "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
];
/** The settings of an API whose covers lie at this edge. */
export const coversAt = (edge: string): Record<string, string> => ({
  EDGE_SUPPLIER: "bunny",
  EDGE_BASE_URL: edge,
  EDGE_SIGNING_KEY: "a-zone-key-for-tests",
});
/** What the worker writes for a cover; `share` names its two pictures for link readers (VD-215.08). */
export const MANIFEST = { v: 1, width: 1080, height: 1920, sizes: [270, 360, 720, 1080] };
export const SHARED = {
  ...MANIFEST,
  share: [
    { file: "wide.jpg", w: 1200, h: 630 },
    { file: "tall.jpg", w: 1080, h: 1920 },
  ],
};

/** Gives a drama a finished cover and answers its folder at the edge. */
export async function newCover(s: Stage, drama: string, manifest: object): Promise<string> {
  const { id, code } = only(
    await s.seed(
      `insert into app.media_assets (owner_id, drama_id, kind, bytes, checksums, object_key, state, sha256, package, digest, manifest)
       select owner_id, id, 'cover', 1, '{x}', 'k/' || gen_random_uuid(), 'ready', repeat('a', 64),
         replace(gen_random_uuid()::text, '-', ''), repeat('b', 64), $2 from app.dramas where id = $1 returning id, package as code`,
      [drama, JSON.stringify(manifest)],
    ),
  );
  await s.seed("update app.dramas set cover_id = $2 where id = $1", [drama, id]);
  return `/c/${drama}/${code}/`;
}

const SIGNS: Record<string, string> = {
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
  "&amp;": "&",
};
const META = /<meta (?:property|name)="(?<name>[^"]+)" content="(?<text>[^"]*)">/gu;
/** What the head of a page says under a name, in its order. */
export const told = (page: string, name: string): string[] =>
  [...page.matchAll(META)]
    .filter((tag) => tag.groups?.name === name)
    .map((tag) =>
      String(tag.groups?.text).replaceAll(
        /&(?:lt|gt|quot|#39|amp);/gu,
        (sign) => SIGNS[sign] ?? "",
      ),
    );
