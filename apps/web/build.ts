// `node apps/web/build.ts [folder]`: the web pages as they are served. A .ts file becomes the .js that the browser loads, the client
// of our contract is put beside the staff page, and everything else is copied. No bundler and no package. WATCHER_ORIGIN names the
// watcher at the other supplier (VD-913.09); without it the pages know none.
import { cp, mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { stripTypeScriptTypes } from "node:module";
import { basename, dirname, extname, join } from "node:path";

const FROM = join(import.meta.dirname, "public");
const CLIENT = join(import.meta.dirname, "../../packages/contracts/src/client.gen.ts");

/** In the browser every file stands beside the one that imports it; the holes that types leave behind are closed. */
async function script(file: string, out: string): Promise<void> {
  const code = stripTypeScriptTypes(await readFile(file, "utf8"))
    .replaceAll(/( from )"[^"]*?([\w.-]+)\.ts"/g, '$1"./$2.js"')
    .replaceAll(/^\s+$/gm, "")
    .replaceAll(/\n{2,}/g, "\n");
  await writeFile(join(out, `${basename(file, ".ts")}.js`), code);
}
async function page(file: string, out: string, watcher: string): Promise<void> {
  const text = await readFile(file, "utf8");
  await writeFile(join(out, basename(file)), text.replaceAll("WATCHER_ORIGIN", watcher));
}

export async function build(to: string, watcher: string): Promise<void> {
  if (watcher !== "" && URL.parse(watcher)?.origin !== watcher)
    throw new Error("Invalid WATCHER_ORIGIN");
  for (const entry of await readdir(FROM, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const file = join(entry.parentPath, entry.name);
    const out = join(to, dirname(file).slice(FROM.length));
    await mkdir(out, { recursive: true });
    if (extname(file) === ".ts") await script(file, out);
    else if (extname(file) === ".html") await page(file, out, watcher);
    else await cp(file, join(out, entry.name));
  }
  await script(CLIENT, join(to, "staff"));
}
if (import.meta.main)
  await build(
    process.argv[2] ?? join(import.meta.dirname, "dist"),
    process.env.WATCHER_ORIGIN ?? "",
  );
