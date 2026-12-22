// Makes both clients from a contract, compiles the Kotlin one with the rules of the app's build, and plays cases.
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { after, before } from "node:test";
import { ERROR_CODES } from "@tribe/policy";
import { clientFiles } from "../../../scripts/contracts/files.ts";
import { type Case, everyCall, type Outcome, playKotlin } from "./calls.ts";
import { CLIENT, compile, kotlinFiles } from "./kotlin.ts";

export interface Built {
  /** What the compiler said; nothing when all is well. */
  said: string;
  readonly folder: string;
  readonly classes: string;
  /** The web client, as one file. */
  readonly web: string;
  readonly play: (cases: Case[]) => Promise<Outcome[]>;
}

/** The clients of a contract, ready when the first test of the file begins. `more` are Kotlin files of the test. */
export async function clientsOf(document: unknown, more: string[] = []): Promise<Built> {
  const folder = await mkdtemp(join(tmpdir(), "tribe-client-"));
  after(() => rm(folder, { recursive: true, force: true }));
  const classes = join(folder, "classes");
  const web = join(folder, "client.gen.ts");
  const built: Built = {
    said: "not compiled",
    folder,
    classes,
    web,
    play: (cases) => playKotlin([classes], folder, cases),
  };
  before(async () => {
    built.said = await make(document, built, more);
  });
  return built;
}

async function make(
  document: unknown,
  { folder, classes, web }: Built,
  more: string[],
): Promise<string> {
  const made = join(folder, "made");
  await mkdir(made);
  const files = [...clientFiles(document, Object.keys(ERROR_CODES))];
  const kotlin = new Map(
    files
      .filter(([path]) => path.startsWith("packages/") && path.endsWith(".kt"))
      .map(([path, text]) => [basename(path), text]),
  );
  kotlin.set("EveryCall.kt", everyCall(document));
  for (const [name, text] of kotlin) await writeFile(join(made, name), text);
  await writeFile(web, files.find(([path]) => path.endsWith("client.gen.ts"))?.[1] ?? "");
  // The hand-written files of the client; those that the contract makes come from the folder above.
  const written = kotlinFiles(CLIENT).filter((file) => !kotlin.has(basename(file)));
  const tests = join(import.meta.dirname, "kotlin/Runs.kt");
  return compile([...written, ...kotlinFiles(made), tests, ...more], classes);
}
