import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT, currentDoc, genClient, stable } from "./lib.mjs";
const doc = currentDoc();
writeFileSync(join(ROOT, "openapi.json"), stable(doc));
writeFileSync(join(ROOT, "src", "client.gen.ts"), genClient(doc));
console.log(JSON.stringify({ generated: ["packages/contracts/openapi.json", "packages/contracts/src/client.gen.ts"] }));
