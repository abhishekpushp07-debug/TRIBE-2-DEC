// VD-322.14: how a page is written. Everything put into `markup` is text and stays text; only what `markup` made itself goes in as it
// is. No script stands in a page, and the one style is named by its hash, so the rule that goes with every page can be strict.
import { createHash } from "node:crypto";
import type { Response } from "express";
import { videoOrigin } from "../playback/play";
import { fileNamed } from "./files";
import { ICONS, LOOK } from "./look";
import type { Language } from "./texts";

/** What `markup` made. */
export class Markup {
  readonly text: string;
  constructor(text: string) {
    this.text = text;
  }
}
const ENTITIES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};
const escaped = (text: string): string => text.replaceAll(/[&<>"']/gu, (c) => ENTITIES[c] ?? c);

type Value = string | number | Markup | readonly Markup[];
function written(value: Value): string {
  if (value instanceof Markup) return value.text;
  if (typeof value === "string" || typeof value === "number") return escaped(String(value));
  return value.map(({ text }) => text).join("");
}
export function markup(parts: TemplateStringsArray, ...values: Value[]): Markup {
  return new Markup(String.raw({ raw: parts }, ...values.map(written)));
}
export const NOTHING = new Markup("");

/** An icon in white outline. It says nothing: the button around it has the name. */
export const icon = (name: keyof typeof ICONS): Markup =>
  markup`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[name]}" /></svg>`;

/** Data for the page's script. A browser never runs a block of this type, and no "<" in it can end the block. */
export const data = (id: string, value: object): Markup => {
  const text = new Markup(JSON.stringify(value).replaceAll("<", String.raw`\u003c`));
  return markup`<script type="application/json" id="${id}">${text}</script>`;
};

interface Parts {
  title: string;
  language: Language;
  head?: Markup;
  body: Markup;
}
export function pageText({ title, language, head = NOTHING, body }: Parts): string {
  const page = markup`<html lang="${language}">
    <head>
      <meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
      <meta name="theme-color" content="#05060F">
      <link rel="icon" href="${fileNamed("mark")}" type="image/svg+xml">
      <title>${title}</title>
      ${head}
      <style>${new Markup(LOOK)}</style>
    </head>
    <body>${body}</body>
  </html>`;
  return `<!doctype html>${page.text.replaceAll(/\n\s+/gu, "\n")}`;
}

const STYLE = createHash("sha256").update(LOOK).digest("base64");
/** Set before every page, also before one that says no. Nothing may run or load but our own files and what the video edge sends. */
export function guard(res: Response): void {
  const edge = videoOrigin();
  const rule = [
    "default-src 'none'",
    "script-src 'self'",
    `style-src 'sha256-${STYLE}'`,
    `img-src 'self' ${edge}`,
    `media-src blob: ${edge}`,
    `connect-src 'self' ${edge}`,
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
    "require-trusted-types-for 'script'",
    "trusted-types 'none'",
  ];
  res.setHeader("content-security-policy", rule.map((line) => line.trim()).join("; "));
}
