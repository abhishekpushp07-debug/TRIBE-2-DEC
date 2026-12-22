// Compiles and runs Kotlin for the tests, with no Gradle: the compiler that a build of the Android app has already
// downloaded, or else `kotlinc` on the path.
import { execFile } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { delimiter, join } from "node:path";

const REPO = join(import.meta.dirname, "../../..");
/** The hand-written part of the client and what the contract makes, as they are compiled into the app. */
export const CLIENT = join(REPO, "packages/contracts/src/kotlin");
/** The rules of the app's own build: every warning is an error. */
const STRICT = ["-Werror", "-Wextra", "-Xjsr305=strict", "-jvm-target", "11"];
const MAIN = "org.jetbrains.kotlin.cli.jvm.K2JVMCompiler";

/** A folder that is gone after the test, also when the test fails. */
export async function scratch(t: { after: (end: () => Promise<void>) => void }): Promise<string> {
  const folder = await mkdtemp(join(tmpdir(), "tribe-kotlin-"));
  t.after(() => rm(folder, { recursive: true, force: true }));
  return folder;
}

export const kotlinFiles = (folder: string): string[] =>
  readdirSync(folder)
    .filter((name) => name.endsWith(".kt"))
    .map((name) => join(folder, name));

/** What the compiler says; nothing when all is well. `known` are classes that were compiled before. */
export async function compile(
  sources: string[],
  out: string,
  known: string[] = [],
): Promise<string> {
  const { jars, library } = compiler();
  const given = [...known, ...(library === undefined ? [] : [library])];
  const paths = given.length === 0 ? [] : ["-cp", given.join(delimiter)];
  const options = [...STRICT, ...paths, "-d", out, ...sources];
  const { output } =
    jars === undefined
      ? await start("kotlinc", options)
      : await java(
          ["-Xmx1g", "-XX:TieredStopAtLevel=1", "-XX:+UseSerialGC", "-cp", jars],
          [MAIN, "-no-stdlib", "-no-reflect", ...options],
        );
  return output;
}

/** Runs `main` of the file Runs.kt and gives what it prints. */
export async function run(classes: string[], values: string[]): Promise<string> {
  const { library } = compiler();
  const main = ["dev.tribe.contracts.RunsKt", ...values];
  const { output, code } =
    library === undefined
      ? await start("kotlin", ["-cp", classes.join(delimiter), ...main])
      : await java(["-Xmx512m", "-cp", [...classes, library].join(delimiter)], main);
  if (code !== 0)
    throw new Error(`the Kotlin program ended with ${String(code)}: ${output.slice(-2000)}`);
  return output;
}

function compiler(): { jars?: string; library?: string } {
  const versions = readFileSync(join(REPO, "apps/android/gradle/libs.versions.toml"), "utf8");
  const [, version = ""] = /^kotlin = "([^"]+)"$/mu.exec(versions) ?? [];
  const home = process.env.GRADLE_USER_HOME ?? join(homedir(), ".gradle");
  const caches = [process.env.GRADLE_RO_DEP_CACHE ?? "", join(home, "caches")];
  for (const cache of caches) {
    const files = join(cache, "modules-2/files-2.1");
    const library = jar(files, "org.jetbrains.kotlin/kotlin-stdlib", version);
    if (library === undefined) continue;
    const own = ["compiler-embeddable", "script-runtime", "daemon-embeddable"].map((name) =>
      jar(files, `org.jetbrains.kotlin/kotlin-${name}`, version),
    );
    const others = [
      "org.jetbrains/annotations",
      "org.jetbrains.kotlin/kotlin-reflect",
      "org.jetbrains.kotlinx/kotlinx-coroutines-core-jvm",
    ];
    const all = [...own, ...others.map((name) => jar(files, name)), library];
    if (!all.includes(undefined)) return { jars: all.join(delimiter), library };
  }
  return {};
}

/** The newest version when none is named. */
function jar(files: string, name: string, version?: string): string | undefined {
  const folder = join(files, name);
  if (!existsSync(folder)) return undefined;
  const [newest = ""] = readdirSync(folder).toSorted((a, b) =>
    b.localeCompare(a, "en", { numeric: true }),
  );
  const found = version ?? newest;
  const file = `${name.split("/").at(-1) ?? ""}-${found}.jar`;
  if (!existsSync(join(folder, found))) return undefined;
  const at = readdirSync(join(folder, found)).map((hash) => join(folder, found, hash, file));
  return at.find((path) => existsSync(path));
}

const java = (options: string[], main: string[]) =>
  start(process.env.JAVA_HOME === undefined ? "java" : join(process.env.JAVA_HOME, "bin/java"), [
    "-XX:-UsePerfData",
    ...options,
    ...main,
  ]);

function start(
  program: string,
  values: string[],
): Promise<{ output: string; code: number | string }> {
  return new Promise((done, fail) => {
    execFile(program, values, { maxBuffer: 64 * 1024 * 1024 }, (error, stdout, stderr) => {
      if (error?.code === "ENOENT") {
        const how =
          "Build the Android app once (apps/android/gradlew :app:compileDebugKotlin) or install kotlinc";
        fail(new Error(`${program} is not here. ${how}`));
        return;
      }
      // The JVM names the options that it took from the environment; they are no word of the compiler.
      const said = (stdout + stderr).split("\n").filter((line) => !line.startsWith("Picked up "));
      done({ output: said.join("\n").trim(), code: error?.code ?? 0 });
    });
  });
}
