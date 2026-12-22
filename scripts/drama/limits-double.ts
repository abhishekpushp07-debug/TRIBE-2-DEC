// What stands at the edge double beside the right to a file (VD-319): the line for each locked playlist. The rules are the edge's own
// (apps/edge); here they only get what a real edge gives them, and the caller says in x-from which address it plays the part of.
import { createHmac } from "node:crypto";
import type { IncomingMessage } from "node:http";
import { lineOf } from "../../apps/edge/line.ts";

export interface Guard {
  /** This file went out to its caller. */
  gave: (req: IncomingMessage, path: string) => void;
}
export const OPEN: Guard = {
  gave: () => {
    // no line is written
  },
};
interface Parts {
  /** The edge's own key for the hash of an address. */
  key: string;
  write: (line: string) => void;
  /** The time at the edge; without it the real one. */
  time?: () => number;
}
const fromOf = (req: IncomingMessage): string => String(req.headers["x-from"] ?? "127.0.0.1");

export function guardOf({ key, write, time = Date.now }: Parts): Guard {
  const mac = (text: string) => createHmac("sha256", key).update(text).digest("hex");
  return {
    gave: (req, path) => {
      const day = new Date(time()).toISOString().slice(0, 10);
      const line = lineOf({ path, address: req.url ?? "", ip: fromOf(req) }, day, mac);
      if (line !== null) write(line);
    },
  };
}
