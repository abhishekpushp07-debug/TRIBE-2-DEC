// VD-322.09 and .11: what a web address says when it has nothing to show. The same bytes for every reader and every such link, in
// both languages, and one way on. A drama that is gone says why, never what it was (ruling 20).
import type { Response } from "express";
import { absentHeaders, type Why } from "../edge";
import { markup, pageText } from "./html";
import { LANGUAGES, say } from "./texts";

const STATUS: Record<Why, number> = {
  unknown: 404,
  creator: 410,
  rules: 410,
  legal: 410,
  unavailable: 410,
  away: 503,
};

export function notice(res: Response, why: Why): void {
  const [step, to] = why === "away" ? (["again", ""] as const) : (["front", "/"] as const);
  const lines = LANGUAGES.map(
    (language) => markup`<p lang="${language}">${say(why, language)}</p>`,
  );
  const names = LANGUAGES.map(
    (language) => markup`<span lang="${language}">${say(step, language)}</span>`,
  );
  const body = markup`<main class="notice">
    ${lines}<a class="pill main" href="${to}">${names}</a>
  </main>`;
  res.removeHeader("x-correlation-id");
  for (const header of Object.entries(absentHeaders(why))) res.setHeader(...header);
  res
    .status(STATUS[why])
    .type("html")
    .send(pageText({ title: "Tribe", language: "hi", body }));
}
