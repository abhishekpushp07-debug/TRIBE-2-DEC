import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { REPO, currentDoc, generated, stable } from "./lib.mjs";
const doc = currentDoc();
const files = new Map([["packages/contracts/openapi.json", stable(doc)], ...generated(doc)]);
for (const [path, text] of files) {
  await mkdir(dirname(join(REPO, path)), { recursive: true });
  await writeFile(join(REPO, path), text);
}
console.log(JSON.stringify({ generated: [...files.keys()] }));
