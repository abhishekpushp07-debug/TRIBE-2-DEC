// The navigation registry (data generated from mobile/src/shell/registry.ts) and its rules, mirrored from mobile.
import { stacked, tabs as generatedTabs } from "../generated/registry.js";

export { stacked };

export const tabs = Object.freeze(generatedTabs.map((e) => Object.freeze({ ...e })));

/** Server flags gate each entry: `shell.<id>` must be on. Missing means off. */
export function applyFlags(list, flags) {
  return list.map((e) => ({ ...e, enabled: e.enabled && flags[`shell.${e.id}`] === true }));
}

/** Visible bar entries: switched-off entries are dropped, never rendered as phantom tabs. */
export function visibleTabs(list = tabs) {
  return list.filter((e) => e.enabled);
}

/** What a deep link to a tab id should show. */
export function tabStatus(id, list = tabs) {
  const e = list.find((x) => x.id === id && x.kind === "destination");
  return e && e.enabled ? "show" : "unavailable";
}
