import { readFileSync as read } from "node:fs";
export const text = (p: string): string => read(p, "utf8");
