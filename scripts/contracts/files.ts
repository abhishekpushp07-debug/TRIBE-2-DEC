// Every file that is made from the contract and the error codes, by its path from the repository's root.
import { writeKotlin } from "./kotlin.ts";
import { writeWeb } from "./typescript.ts";
import { writeWords } from "./words.ts";

export function clientFiles(document: unknown, codes: readonly string[]): Map<string, string> {
  const web = writeWeb(document);
  const kotlin = [...writeKotlin(document, codes)];
  return new Map([
    ["packages/contracts/src/client.gen.ts", web],
    ["mobile/src/api/client.gen.ts", web],
    ...kotlin.map(([name, text]) => [`packages/contracts/src/kotlin/${name}`, text] as const),
    ...writeWords(codes),
  ]);
}
