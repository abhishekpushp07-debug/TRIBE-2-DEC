// The line between an API and its database, counted. The shared cluster's own statistics forget entries while others work.
import { once } from "node:events";
import { type Socket, connect, createServer } from "node:net";

export interface Wire {
  /** Give this to the API in place of the real address. */
  readonly url: string;
  /** How many statements that name `word` the API has run so far; without one, the word this line was opened with. */
  readonly sent: (word?: string) => number;
  /** How many of its statements the database has refused so far. */
  readonly failed: () => number;
  readonly close: () => void;
}

type Take = (kind: string, words: readonly string[]) => void;
/**
 * Reads what one side of a connection says. A message is a letter, its length and its words; the first one of the API has no
 * letter (`head` 0).
 */
function listener(head: 0 | 1, take: Take): (chunk: Buffer) => void {
  let [rest, letter]: [Buffer, number] = [Buffer.alloc(0), head];
  return (chunk) => {
    rest = Buffer.concat([rest, chunk]);
    while (rest.length >= letter + 4 && rest.length >= letter + rest.readInt32BE(letter)) {
      const end = letter + rest.readInt32BE(letter);
      take(rest.toString("latin1", 0, letter), rest.toString("utf8", letter + 4, end).split("\0"));
      rest = rest.subarray(end);
      letter = 1;
    }
  };
}
/** Adds each statement to `ran` when it is run, a prepared one by its text. */
function statements(ran: string[]): Take {
  const texts = new Map<string, string>();
  let bound = "";
  return (kind, [first = "", second = ""]) => {
    if (kind === "P") texts.set(first, second);
    if (kind === "B") bound = texts.get(second) ?? "";
    if (kind === "E") ran.push(bound);
    if (kind === "Q") ran.push(first);
  };
}

/** `word`: what a statement must name to be counted; without one every statement counts. */
export async function wire(url: string, word = ""): Promise<Wire> {
  const real = new URL(url);
  const [port, host] = [Number(real.port), real.hostname];
  const open = new Set<Socket>();
  const ran: string[] = [];
  let refused = 0;
  const answers: Take = (kind) => {
    if (kind === "E") refused += 1;
  };
  const server = createServer((inward) => {
    const outward = connect(port, host);
    open.add(inward).add(outward);
    inward.on("data", listener(0, statements(ran)));
    outward.on("data", listener(1, answers));
    inward.on("error", () => outward.destroy()).pipe(outward);
    outward.on("error", () => inward.destroy()).pipe(inward);
  }).listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (address === null || typeof address === "string") throw new Error("no port");
  real.host = `127.0.0.1:${address.port}`;
  const close = () => {
    server.close();
    for (const socket of open) socket.destroy();
  };
  const sent = (name = word) => ran.filter((text) => text.includes(name)).length;
  return { url: real.toString(), sent, failed: () => refused, close };
}
