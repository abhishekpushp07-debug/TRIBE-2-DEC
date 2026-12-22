/// <reference lib="dom" />
// VD-717.05: after one read every page under /legal/ opens without a network. What the API said is kept by page.ts.
{
  const PAGES = "legal-pages-1";
  const FILES = ["rules.html", "page.css", "page.js", "rules.js"];

  interface Host {
    skipWaiting: () => Promise<void>;
    clients: { claim: () => Promise<void> };
  }
  const isHost = (it: object): it is Host => "skipWaiting" in it && "clients" in it;
  interface Step extends Event {
    waitUntil: (work: Promise<unknown>) => void;
  }
  const isStep = (event: Event): event is Step => "waitUntil" in event;
  interface Ask extends Event {
    request: Request;
    respondWith: (answer: Promise<Response>) => void;
  }
  const isAsk = (event: Event): event is Ask => "respondWith" in event;

  async function install(): Promise<void> {
    await (await caches.open(PAGES)).addAll(FILES);
    if (isHost(self)) await self.skipWaiting();
  }
  /** The newest file when there is a network, else the kept one. */
  async function file(request: Request): Promise<Response> {
    const kept = await caches.open(PAGES);
    try {
      const fresh = await fetch(request);
      if (fresh.ok) await kept.put(new URL(request.url).pathname, fresh.clone());
      return fresh;
    } catch {
      return (await kept.match(request, { ignoreSearch: true })) ?? Response.error();
    }
  }

  self.addEventListener("install", (event) => {
    if (isStep(event)) event.waitUntil(install());
  });
  self.addEventListener("activate", (event) => {
    if (isStep(event) && isHost(self)) event.waitUntil(self.clients.claim());
  });
  self.addEventListener("fetch", (event) => {
    if (!isAsk(event)) return;
    const { method, url } = event.request;
    if (method === "GET" && new URL(url).pathname.startsWith("/legal/"))
      event.respondWith(file(event.request));
  });
}
