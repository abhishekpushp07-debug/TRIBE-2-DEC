// The line between an API and its database, counted. The shared cluster's own statistics forget entries while others work.
import { once } from "node:events";
import { type Socket, connect, createServer } from "node:net";

export interface Wire {
  /** Give this to the API in place of the real address. */
  readonly url: string;
  /** How many statements that name `word` the API has sent so far; without one, the word this line was opened with. */
  readonly sent: (word?: string) => number;
  readonly close: () => void;
}

/** `word`: what a statement must name to be counted; without one every message counts, and a new connection sends a few. */
export async function wire(url: string, word = ""): Promise<Wire> {
  const real = new URL(url);
  const [port, host] = [Number(real.port), real.hostname];
  const open = new Set<Socket>();
  const said: string[] = [];
  const server = createServer((inward) => {
    const outward = connect(port, host);
    open.add(inward).add(outward);
    inward.on("data", (chunk) => {
      said.push(chunk.toString());
    });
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
  const sent = (name = word) => said.filter((text) => text.includes(name)).length;
  return { url: real.toString(), sent, close };
}
