// `contract check` (REQ-1108/1109, Q-1104): prints [] and exits 0 when the API's operations, the committed
// openapi.json and the generated client agree; otherwise prints each drift and exits 1.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT, currentDoc, genClient, stable } from "./lib.mjs";
const dir = process.env.CONTRACT_DIR ?? ROOT;
const ops = (d) => Object.entries(d.paths ?? {}).flatMap(([p, i]) => Object.entries(i).map(([m, o]) => `${m.toUpperCase()} ${p} ${o.operationId}`));
const code = currentDoc();
const drift = [];
const file = join(dir, "openapi.json");
const committed = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : { paths: {} };
for (const o of ops(code)) if (!ops(committed).includes(o)) drift.push(`in code, not in openapi.json: ${o}`);
for (const o of ops(committed)) if (!ops(code).includes(o)) drift.push(`in openapi.json, not in code: ${o}`);
if (!drift.length && stable(committed) !== stable(code)) drift.push("openapi.json differs from the code's document (schemas or metadata); run npm run contract:gen");
const clientFile = join(dir, "src", "client.gen.ts");
if (!existsSync(clientFile) || readFileSync(clientFile, "utf8") !== genClient(committed)) drift.push("client.gen.ts is not generated from openapi.json; run npm run contract:gen");
console.log(JSON.stringify(drift));
process.exit(drift.length ? 1 : 0);
