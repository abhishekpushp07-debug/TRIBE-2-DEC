// The drafts of docs/legal with their blanks filled, so that a test can publish them.
import { readFileSync } from "node:fs";
import { join } from "node:path";

const draft = (scope: string, locale: string): string =>
  readFileSync(join(import.meta.dirname, "../../docs/legal", `${scope}.${locale}.md`), "utf8")
    .replaceAll(/\[\[[^\]]*\]\]/gu, "Test")
    .trim();
export interface Texts {
  scope: string;
  en: string;
  hi: string;
}
/** `mark` makes this edition differ from the one before. */
export const texts = (scope: string, mark = ""): Texts => ({
  scope,
  en: `${draft(scope, "en")}${mark}`,
  hi: `${draft(scope, "hi")}${mark}`,
});
