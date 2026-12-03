// The registry entries as the shell shows them: each gated by its verified `shell.<id>` flag (Tribe 5).
import { applyFlags, tabs } from "./registry";
import { useFlags } from "../flags";

export function useShellTabs() {
  return applyFlags(tabs, useFlags().flags);
}
