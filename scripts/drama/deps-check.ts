// VD-102.04 (ruling 18): no service and no library enters the tree without a written measurement. It reads the package files,
// the Gradle files and the host's database engine against scripts/drama/deps-allowed.json. There, "base" is what the tree held
// on 22 December 2026; any other name has the numbers beside it that made it needed, added in the same commit by a person.
// The old apps in mobile/, frontend/ and legacy/ ship nowhere and are not read.
//   node scripts/drama/deps-check.ts [root]     exit 1 names each file and name
import { globSync, readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = process.argv[2] ?? join(import.meta.dirname, "..", "..");
const LIST = "scripts/drama/deps-allowed.json";
const text = (file: string): string => readFileSync(join(ROOT, file), "utf8");
const find = (pattern: string): string[] =>
  globSync(pattern, { cwd: ROOT, exclude: ["**/node_modules/**", "**/build/**", "**/dist/**"] });

const KINDS = ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies"];
/** The names under one member of a JSON file, each with its value: a version, or the reason a name is allowed. */
function members(file: string, key: string): Map<string, string> {
  const all: unknown = JSON.parse(text(file));
  const held: unknown = typeof all === "object" && all !== null ? Reflect.get(all, key) : null;
  const pairs = typeof held === "object" && held !== null ? Object.entries(held) : [];
  return new Map(pairs.map(([name, value]) => [name, String(value)]));
}

const [npm, android, engines] = ["npm", "android", "engines"].map((key) => members(LIST, key));
const problems: string[] = [];
const files: string[] = [];
const names = new Set<string>();
/** A name on the list ends in * for every library of one group. */
const known = (list: Map<string, string> | undefined, name: string): boolean =>
  list?.has(name) === true || list?.has(`${name.split(":")[0] ?? ""}:*`) === true;

function judge(file: string, list: Map<string, string> | undefined, used: readonly string[]): void {
  files.push(file);
  for (const name of used) {
    names.add(name);
    if (!known(list, name)) problems.push(`${file}: ${name} is not in ${LIST}`);
  }
}

for (const list of [npm, android, engines])
  for (const [name, why] of list ?? [])
    if (why !== "base" && !/\d/u.test(why)) problems.push(`${LIST}: ${name} has no measurement`);

for (const file of ["package.json", ...find("{apps,packages}/**/package.json")]) {
  const used = KINDS.flatMap((kind) => [...members(file, kind)]);
  const outside = used.filter(([name]) => !name.startsWith("@tribe/"));
  judge(
    file,
    npm,
    outside.map(([name]) => name),
  );
  // An exact version and nothing else: another package cannot come in under a name that is allowed.
  for (const [name, version] of outside)
    if (!/^\d+\.\d+\.\d+$/u.test(version)) problems.push(`${file}: ${name} is not one version`);
}
const LIBRARY = /(?:module = |\w+\()"([\w.-]+:[\w.-]+)(?::[^"]*)?"/gu;
const PLUGIN = /\bid(?: = |\()"([\w.-]+)"/gu;
for (const file of [
  "apps/android/gradle/libs.versions.toml",
  ...find("apps/android/**/*.gradle.kts"),
])
  judge(
    file,
    android,
    [LIBRARY, PLUGIN].flatMap((kind) => [...text(file).matchAll(kind)].map((hit) => hit[1] ?? "")),
  );
for (const file of find(".do/*.yaml"))
  judge(
    file,
    engines,
    [...text(file).matchAll(/^\s*(?:- )?engine:\s*"?(\w+)/gmu)].map((hit) => hit[1] ?? ""),
  );

const count = `${files.length} files, ${names.size} names`;
console.log([...problems, `deps-check: ${count}, ${problems.length} not allowed`].join("\n"));
process.exitCode = problems.length > 0 ? 1 : 0;
