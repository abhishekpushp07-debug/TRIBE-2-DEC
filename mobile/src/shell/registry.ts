// Versioned navigation registry (CS-145): the five bottom targets, in fixed order. Pure TypeScript (type-only
// imports), so the registry test runs in plain Node. `enabled` is the client-side seam for Tribe 5 server flags.
import type { StringKey } from "../i18n/strings";

export const NAV_REGISTRY_VERSION = 1;
export const MAX_TABS = 5;

export type IconName = { ios: string; android: string; web: string };
export type TabEntry = {
  id: "home" | "colleges" | "tribes" | "connections" | "create";
  kind: "destination" | "action";
  route: "/home" | "/colleges" | "/tribes" | "/connections" | null; // actions have no route
  labelKey: StringKey;
  icon: IconName;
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

const sym = (ios: string, material: string): IconName => ({ ios, android: material, web: material });

export const tabs = defineTabs([
  { id: "home", kind: "destination", route: "/home", labelKey: "tab.home", icon: sym("house", "home"), enabled: true },
  { id: "colleges", kind: "destination", route: "/colleges", labelKey: "tab.colleges", icon: sym("building.columns", "school"), enabled: true },
  { id: "tribes", kind: "destination", route: "/tribes", labelKey: "tab.tribes", icon: sym("circle.hexagongrid", "diversity_3"), enabled: true },
  { id: "connections", kind: "destination", route: "/connections", labelKey: "tab.connections", icon: sym("person.2", "group"), enabled: true },
  { id: "create", kind: "action", route: null, labelKey: "tab.create", icon: sym("plus.square", "add_box"), enabled: true },
]);

/** Stacked screens reached from the title bar (not tabs). */
export const stacked = {
  search: { route: "/search", labelKey: "action.search", icon: sym("magnifyingglass", "search") },
  inbox: { route: "/inbox", labelKey: "action.inbox", icon: sym("tray", "inbox") },
  profile: { route: "/profile", labelKey: "action.profile", icon: sym("person.crop.circle", "account_circle") },
} as const;

/** Visible bar entries: switched-off entries are dropped, never rendered as phantom tabs. */
export function visibleTabs(list: readonly TabEntry[] = tabs): TabEntry[] {
  return list.filter((e) => e.enabled);
}

/** What a deep link to a tab id should show. */
export function tabStatus(id: string, list: readonly TabEntry[] = tabs): "show" | "unavailable" {
  const e = list.find((x) => x.id === id && x.kind === "destination");
  return e && e.enabled ? "show" : "unavailable";
}
