// The line between an API and its database, counted. The shared cluster's own statistics forget entries while others work.
import { once } from "node:events";
import { type Socket, connect, createServer } from "node:net";

export interface Wire {
  /** Give this to the API in place of the real address. */
  readonly url: string;
  /** How many statements that name `word` the API has sent so far. */
  readonly sent: () => number;
  readonly close: () => void;
}

export async function wire(url: string, word: string): Promise<Wire> {
  const real = new URL(url);
  const [port, host] = [Number(real.port), real.hostname];
  const open = new Set<Socket>();
  let sent = 0;
  const server = createServer((inward) => {
    const outward = connect(port, host);
    open.add(inward).add(outward);
    inward.on("data", (chunk) => {
      if (chunk.includes(word)) sent += 1;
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
  return { url: real.toString(), sent: () => sent, close };
}
