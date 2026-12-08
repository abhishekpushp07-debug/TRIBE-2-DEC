// P006 L (REQ-1512): a notification opens its route only for the current account, and only by route id.
import type { Tag } from "./partition";
import { isRoute, type Route } from "./deeplink";
export function resolveNotification(n: { account: string; route: unknown }, cur: Tag | null): { route: Route } | { neutral: true } {
  if (!cur || n.account !== cur.account || !isRoute(n.route)) return { neutral: true };
  return { route: { name: n.route.name, id: n.route.id } };
}
