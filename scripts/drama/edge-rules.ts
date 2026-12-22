// VD-304.02. Packs apps/edge/check.ts into the one file that goes to the supplier, and runs those very bytes as the supplier does:
// with the names that its runtime has and nothing else.
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import type { IncomingMessage } from "node:http";
import { stripTypeScriptTypes } from "node:module";
import { createContext, runInContext } from "node:vm";
import type { Asked, Word, Words } from "../../apps/edge/check.ts";

export type { Asked } from "../../apps/edge/check.ts";

const SOURCE = new URL("../../apps/edge/check.ts", import.meta.url);
const IMPORT = "import cf from 'cloudfront';\n";
export const sha256 = (text: string): string => createHash("sha256").update(text).digest("hex");

/** The file for the supplier. Types, whole lines of comment and the word "export" are gone; its one import stands in front. */
export async function packed(): Promise<string> {
  const code = stripTypeScriptTypes(await readFile(SOURCE, "utf8"));
  return IMPORT + code.replace(/^export /gmu, "").replace(/^\s*(?:\/\/.*)?\n/gmu, "");
}

export interface BlockList {
  exists: (name: string) => Promise<boolean>;
}
/** The status that the function answers itself, or null when the request goes on. */
export type Rules = (asked: Asked) => Promise<number | null>;
/** Those bytes at work. `log` gets each line that the function writes. */
export function running(code: string, list: BlockList, log: (line: string) => void): Rules {
  const names = createContext({ cf: { kvs: () => list }, console: { log }, atob });
  const handler: unknown = runInContext(`${code.replace(IMPORT, "")}\nhandler`, names);
  if (typeof handler !== "function") throw new Error("the rules have no handler");
  return async (request) => {
    const said: unknown = await Reflect.apply(handler, undefined, [{ request }]);
    if (typeof said !== "object" || said === null) throw new Error("the rules gave no answer");
    const status: unknown = Reflect.get(said, "statusCode");
    return typeof status === "number" ? status : null;
  };
}

/** "a=1&a=2&b" as the supplier shows it: undecoded, a name that comes twice with its first value and with all of them. */
function wordsOf(text: string, between: string): Words {
  const words = new Map<string, Word>();
  for (const part of text.split(between).filter((one) => one !== "")) {
    const [name = "", ...rest] = part.split("=");
    const value = rest.join("=");
    const known = words.get(name);
    if (known) known.multiValue = [...(known.multiValue ?? [{ value: known.value }]), { value }];
    else words.set(name, { value });
  }
  return Object.fromEntries(words);
}
/** A request as the function sees it: the path and the words byte for byte as they were sent. */
export function askedOf(req: IncomingMessage): Asked {
  const [uri = "", ...rest] = (req.url ?? "/").split("?");
  return {
    method: req.method ?? "GET",
    uri,
    querystring: wordsOf(rest.join("?"), "&"),
    cookies: wordsOf(req.headers.cookie ?? "", "; "),
  };
}
