// `contract check` (REQ-1108/1109, Q-1104): prints [] and exits 0 when the API's operations, the committed
// openapi.json and the generated client agree; otherwise prints each drift and exits 1.
import { RequestMethod } from "@nestjs/common";
import { METHOD_METADATA, PATH_METADATA } from "@nestjs/common/constants.js";
import { HealthController } from "../../../apps/api/dist/src/health.controller.js";
import { existsSync, readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { generateHealth, generateKeyValidator } from "../../../scripts/contracts/kotlin.ts";
import { join } from "node:path";
import { ROOT, currentDoc, genClient, stable, unlabelled } from "./lib.mjs";
const dir = process.env.CONTRACT_DIR ?? ROOT;
const ops = (d) => Object.entries(d.paths ?? {}).flatMap(([p, i]) => Object.entries(i).map(([m, o]) => `${m.toUpperCase()} ${p} ${o.operationId}`));
const code = currentDoc();
const drift = [];
// The operation table can agree with generated files after its controller moves.
const handler = HealthController.prototype.health;
const rootPath = Reflect.getMetadata(PATH_METADATA, HealthController);
const routePath = handler && Reflect.getMetadata(PATH_METADATA, handler);
const method = handler && Reflect.getMetadata(METHOD_METADATA, handler);
if (method !== RequestMethod.GET || rootPath !== "api" || routePath !== "health") {
  drift.push("getHealth differs from the compiled Nest route. Restore GET /api/health");
}
const file = join(dir, "openapi.json");
const committed = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : { paths: {} };
for (const o of ops(code)) if (!ops(committed).includes(o)) drift.push(`in code, not in openapi.json: ${o}`);
for (const o of ops(committed)) if (!ops(code).includes(o)) drift.push(`in openapi.json, not in code: ${o}`);
if (!drift.length && stable(committed) !== stable(code)) drift.push("openapi.json differs from the code's document (schemas or metadata); run npm run contract:gen");
for (const at of unlabelled(committed)) drift.push(`shows a drama and does not say whether AI made it: ${at}`);
const clientFile = join(dir, "src", "client.gen.ts");
if (!existsSync(clientFile) || readFileSync(clientFile, "utf8") !== genClient(committed)) drift.push("client.gen.ts is not generated from openapi.json; run npm run contract:gen");
async function checkKotlin(fileName, generate) {
  const kotlin = "src/kotlin/" + fileName;
  const artifact = join(dir, kotlin);
  try {
    if (!existsSync(artifact) || (await readFile(artifact, "utf8")) !== generate(committed)) {
      drift.push(kotlin + " differs from openapi.json. Run npm run contract:gen");
    }
  } catch (error) {
    drift.push(kotlin + " generation failed. " + error.message);
  }
}
await checkKotlin("HealthClient.kt", generateHealth);
await checkKotlin("IdempotencyKey.kt", generateKeyValidator);
console.log(JSON.stringify(drift));
process.exit(drift.length ? 1 : 0);
