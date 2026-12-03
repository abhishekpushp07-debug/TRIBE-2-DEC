// Versioned navigation registry (CS-145): the five bottom targets, in fixed order. Pure TypeScript (type-only
// imports), so the registry test runs in plain Node. `enabled` is the client-side seam for Tribe 5 server flags.
import type { IconKey } from "../design/icons";
import type { StringKey } from "../i18n/strings";

export const NAV_REGISTRY_VERSION = 1;
export const MAX_TABS = 5;

export type TabEntry = {
  id: "home" | "colleges" | "tribes" | "connections" | "create";
  kind: "destination" | "action";
  route: "/home" | "/colleges" | "/tribes" | "/connections" | null; // actions have no route
  labelKey: StringKey;
  icon: IconKey;
  enabled: boolean;
};

export function defineTabs(entries: readonly TabEntry[]): readonly TabEntry[] {
  if (entries.length > MAX_TABS) {
    throw new Error(`navigation registry v${NAV_REGISTRY_VERSION}: ${entries.length} tabs refused; the bottom bar holds exactly ${MAX_TABS}`);
  }
  const ids = new Set(entries.map((e) => e.id));
  if (ids.size !== entries.length) throw new Error("navigation registry: duplicate tab id");
  for (const e of entries) {
    if ((e.kind === "action") !== (e.route === null)) throw new Error(`navigation registry: ${e.id} route/kind mismatch`);
  }
  return Object.freeze(entries.map((e) => Object.freeze({ ...e })));
}

export const tabs = defineTabs([
  { id: "home", kind: "destination", route: "/home", labelKey: "tab.home", icon: "home", enabled: true },
  { id: "colleges", kind: "destination", route: "/colleges", labelKey: "tab.colleges", icon: "colleges", enabled: true },
  { id: "tribes", kind: "destination", route: "/tribes", labelKey: "tab.tribes", icon: "tribes", enabled: true },
  { id: "connections", kind: "destination", route: "/connections", labelKey: "tab.connections", icon: "connections", enabled: true },
  { id: "create", kind: "action", route: null, labelKey: "tab.create", icon: "create", enabled: true },
]);

/** Stacked screens reached from the title bar (not tabs). */
export const stacked = {
  search: { route: "/search", labelKey: "action.search", icon: "search" },
  inbox: { route: "/inbox", labelKey: "action.inbox", icon: "inbox" },
  profile: { route: "/profile", labelKey: "action.profile", icon: "profile" },
} as const satisfies Record<string, { route: string; labelKey: StringKey; icon: IconKey }>;

/** Server flags gate each entry: `shell.<id>` must be on (Tribe 5). Missing means off; built-in client defaults
 * keep the five on when nothing verified is available. */
export function applyFlags(list: readonly TabEntry[], flags: Readonly<Record<string, boolean>>): TabEntry[] {
  return list.map((e) => ({ ...e, enabled: e.enabled && flags[`shell.${e.id}`] === true }));
}

/** Visible bar entries: switched-off entries are dropped, never rendered as phantom tabs. */
export function visibleTabs(list: readonly TabEntry[] = tabs): TabEntry[] {
  return list.filter((e) => e.enabled);
}

/** What a deep link to a tab id should show. */
export function tabStatus(id: string, list: readonly TabEntry[] = tabs): "show" | "unavailable" {
  const e = list.find((x) => x.id === id && x.kind === "destination");
  return e && e.enabled ? "show" : "unavailable";
}
