// npm run contract:save keeps the contract of today as a promise. Run it when an app that was built from it goes out.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { savedContracts } from "./saved.ts";

const folder = join(import.meta.dirname, "../../packages/contracts");
const last = Number(savedContracts(folder).at(-1)?.slice(0, 4) ?? 0);
const file = join(folder, "saved", `${String(last + 1).padStart(4, "0")}.json`);
const contract: unknown = JSON.parse(readFileSync(join(folder, "openapi.json"), "utf8"));
mkdirSync(join(folder, "saved"), { recursive: true });
writeFileSync(file, `${JSON.stringify(contract)}\n`);
console.log(JSON.stringify({ saved: file.slice(folder.length + 1) }));
