// P006 C (REQ-1506): links carry a route name and an opaque id, nothing else (no URLs, no query data). They are held
// until the account is known (S18 resolve-after-account-known), then opened.
import type { Tag } from "./partition";
export const ROUTES = ["item", "settings", "demo"] as const;
export type Route = { name: (typeof ROUTES)[number]; id: string };
const ID = /^[a-z0-9][a-z0-9-]{0,63}$/;
export const isRoute = (r: unknown): r is Route => { const x = r as Record<string, unknown>;
  return !!x && typeof x === "object" && Object.keys(x).every((k) => k === "name" || k === "id") && (ROUTES as readonly string[]).includes(String(x.name)) && ID.test(String(x.id)); };
export function parseLink(url: string): Route | null {
  const m = /^tribe:\/\/([a-z]+)\/([^/?#]+)$/.exec(url); if (!m) return null;
  const r = { name: m[1], id: m[2] }; return isRoute(r) ? r : null;
}
export function createLinkGate() {
  let known = false; const waiting: { r: Route; open: (r: Route) => void }[] = [];
  return {
    open(url: string, open: (r: Route) => void) { const r = parseLink(url); if (!r) return false; if (known) open(r); else waiting.push({ r, open }); return true; },
    accountKnown(_t: Tag | null) { known = true; for (const w of waiting.splice(0)) w.open(w.r); },
    reset() { known = false; waiting.length = 0; },
  };
}
