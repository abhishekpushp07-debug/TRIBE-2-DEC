// P005 E (REQ-1404): fault injection for tests. Node-only (the Expo app never imports this file).
//   faultProxy(target, { kind: "drop-after-act" })   the request reaches the server and it answers; the client's socket is cut
//   faultProxy(target, { kind: "slow", delayMs })     the request and the response are each held delayMs
//   hangingServer()                                    a provider that accepts and never answers (provider timeout)
//   providerDouble({ delayMs })                        a paid-provider stand-in: POST /charge, GET /status/<op_key>
import { createServer, request, type IncomingMessage, type ServerResponse } from "node:http";
import type { Socket } from "node:net";
type Closable = { url: string; close(): Promise<void> };
async function listen(handler: (req: IncomingMessage, res: ServerResponse) => void): Promise<{ url: string; close(): Promise<void> }> {
  const sockets = new Set<Socket>(); const s = createServer(handler);
  s.on("connection", (k) => { sockets.add(k); k.on("close", () => sockets.delete(k)); });
  await new Promise<void>((ok) => s.listen(0, "127.0.0.1", ok));
  return { url: `http://127.0.0.1:${(s.address() as { port: number }).port}`, close: () => new Promise((ok) => { for (const k of sockets) k.destroy(); s.close(() => ok()); }) };
}
const body = (req: IncomingMessage) => new Promise<Buffer>((ok) => { const c: Buffer[] = []; req.on("data", (d) => c.push(d)).on("end", () => ok(Buffer.concat(c))); });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function faultProxy(target: string, mode: { kind: "drop-after-act" } | { kind: "slow"; delayMs: number }): Promise<Closable & { acted(): number }> {
  let acted = 0; const t = new URL(target);
  const srv = await listen(async (req, res) => {
    const b = await body(req); if (mode.kind === "slow") await sleep(mode.delayMs);
    const up = request({ host: t.hostname, port: t.port, method: req.method, path: req.url, headers: { ...req.headers, host: t.host } }, async (ur) => {
      const ub = await body(ur); acted++;
      if (mode.kind === "drop-after-act") { req.socket.destroy(); return; }
      await sleep(mode.delayMs); if (res.destroyed) return;
      res.writeHead(ur.statusCode ?? 502, ur.headers); res.end(ub);
    });
    up.on("error", () => res.destroy()); up.end(b);
  });
  return { ...srv, acted: () => acted };
}

export async function hangingServer(): Promise<Closable & { hits(): number }> {
  let hits = 0; const srv = await listen((req) => { hits++; req.resume(); });
  return { ...srv, hits: () => hits };
}

// TEST-DOUBLE(provider=remote-delivery, paid=yes): records charges by op key, so a restarted worker can reconcile.
export async function providerDouble(o: { delayMs?: number } = {}): Promise<Closable & { started(): number; posts(): number }> {
  const done = new Set<string>(); let started = 0, posts = 0;
  const srv = await listen(async (req, res) => {
    if (req.method === "POST") { started++; const k = JSON.parse((await body(req)).toString()).op_key as string; await sleep(o.delayMs ?? 0); posts++; done.add(k);
      if (!res.destroyed) res.end(JSON.stringify({ ok: true })); return; }
    req.resume(); const k = decodeURIComponent(String(req.url).split("/status/")[1] ?? "");
    if (done.has(k)) res.end(JSON.stringify({ ok: true, reconciled: true })); else { res.statusCode = 404; res.end("{}"); }
  });
  return { ...srv, started: () => started, posts: () => posts };
}
