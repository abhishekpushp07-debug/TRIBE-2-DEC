import * as fs from "node:fs";
export const read = (p: string): string => fs.readFileSync(p, "utf8");
