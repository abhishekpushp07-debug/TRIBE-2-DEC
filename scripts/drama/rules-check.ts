// VD-717.04: every code that says no, holds, removes or strikes leads to one paragraph of the community rules, and both
// languages of the texts have that paragraph, with an example. A new code without one stops the build.
//   node scripts/drama/rules-check.ts [root]     exit 1 names each fault
import { existsSync, globSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const ROOT = process.argv[2] ?? join(import.meta.dirname, "..", "..");
const read = (file: string): string => readFileSync(join(ROOT, file), "utf8");
const all = (text: string, pattern: RegExp): string[] =>
  [...text.matchAll(pattern)].flatMap(([, code]) => code ?? []);

/** Where codes are made, and how one reads there. A statement of SQL counts when it sets or checks a reason. */
const UPPER = /["']([A-Z]{4,}|[A-Z]+(?:_[A-Z]+)+)["']/gu;
const NOT_CODES = /^(?:SIG[A-Z]+|E[A-Z]+|MEDIA_.+|JUDGE_MODEL_PATH|NFKC|INSERT|UPDATE|DELETE)$/u;
const CATEGORY = /^\s*\('([a-z_]+)',\s+'\d+ (?:hours|days)'/gmu;
const statements = (sql: string): string =>
  sql
    .split(";")
    .filter((part) => /\breason\b\s*(?:=|in\b|text check)/u.test(part))
    .join(";");
const PLACES: [string, (text: string) => string[]][] = [
  ["packages/policy/src/index.ts", (text) => all(text, /^ {2}([A-Z_]+): \{/gmu)],
  ["packages/policy/src/words/api.ts", (text) => all(text, UPPER)],
  ["apps/worker/src/media/*.ts", (text) => all(text, UPPER)],
  ["apps/api/src/drama/catalogue/*.ts", (text) => all(text, UPPER)],
  [
    "apps/api/src/drama/safety/notice-texts.ts",
    (text) => all(text.split("const OTHER")[0] ?? "", /^ {2}([a-z_]+): both\(/gmu),
  ],
  ["db/migrations/*.sql", (text) => [...all(statements(text), UPPER), ...all(text, CATEGORY)]],
];
const codes = PLACES.flatMap(([place, find]) =>
  globSync(place, { cwd: ROOT })
    .filter((file) => !file.endsWith(".down.sql"))
    .sort()
    .flatMap((file) => find(read(file)).map((code) => ({ code, file }))),
).filter(({ code }) => !NOT_CODES.test(code));

const SOURCE = "packages/policy/src/paragraphs.ts";
type Table = typeof import("../../packages/policy/src/paragraphs.ts");
const isTable = (it: unknown): it is Table =>
  typeof it === "object" && it !== null && "PARAGRAPHS" in it;
const table: unknown = await import(pathToFileURL(join(ROOT, SOURCE)).href);
if (!isTable(table)) throw new Error(`${SOURCE} holds no table`);
const { PARAGRAPHS, RULES_PAGE } = table;

const homeless = [...new Map(codes.map((found) => [found.code, found])).values()]
  .filter(({ code }) => !Object.hasOwn(PARAGRAPHS, code))
  .map(({ code, file }) => `${file}: ${code} has no paragraph`);

const EXAMPLE = { en: /^Example: \S/mu, hi: /^उदाहरण: \S/mu };
/** The paragraphs of a text by their names. */
const parts = (text: string): Map<string, string> =>
  new Map(
    text.split(/^## /mu).flatMap((part) => {
      const [, name] = /^.+ \{#([a-z-]+)\}$/mu.exec(part) ?? [];
      return name === undefined ? [] : [[name, part]];
    }),
  );
const wanted = [...new Set(Object.values(PARAGRAPHS))];
const texts = (["community", "creator", "privacy"] as const).flatMap((scope) =>
  (["en", "hi"] as const).flatMap((locale) => {
    const file = `docs/legal/${scope}.${locale}.md`;
    const there = parts(read(file));
    const other = parts(read(`docs/legal/${scope}.${locale === "en" ? "hi" : "en"}.md`));
    const needed = new Set([...(scope === "community" ? wanted : []), ...other.keys()]);
    return [
      ...[...needed].filter((name) => !there.has(name)).map((name) => `no paragraph ${name}`),
      ...[...there]
        .filter(([, text]) => !EXAMPLE[locale].test(text))
        .map(([name]) => `${name} has no example`),
    ].map((fault) => `${file}: ${fault}`);
  }),
);
const page = `apps/web/public${RULES_PAGE}`;
const dead = existsSync(join(ROOT, page))
  ? []
  : [`${page}: the page every link leads to is missing`];

const problems = [...homeless, ...texts, ...dead];
const count = `${new Set(codes.map(({ code }) => code)).size} codes, ${wanted.length} paragraphs`;
console.log([...problems, `rules-check: ${count}, ${problems.length} problems`].join("\n"));
process.exitCode = problems.length === 0 ? 0 : 1;
