// The tabs layout: the active tab screen, the bottom bar or side rail, and the Create sheet over it.
import { useRef, useState } from "react";
import { Outlet } from "react-router-dom";

import { CreateSheet } from "./create-sheet";
import { useWide } from "./media";
import { visibleTabs } from "./registry";
import { ShellBar } from "./tab-bar";
import { useShellTabs } from "./use-shell-tabs";

export function TabsLayout() {
  const wide = useWide();
  const entries = visibleTabs(useShellTabs());
  const [createOpen, setCreateOpen] = useState(false);
  const createRef = useRef(null);
  return (
    <div data-testid="tabs-layout" className={wide ? "grid min-h-dvh grid-cols-[232px_minmax(0,1fr)]" : "flex min-h-dvh flex-col"}>
      <div className={wide ? "col-start-2 row-start-1 flex min-w-0 flex-col" : "flex min-w-0 flex-1 flex-col"}>
        <Outlet />
      </div>
      <ShellBar entries={entries} wide={wide} onCreate={() => setCreateOpen(true)} createRef={createRef} />
      <CreateSheet open={createOpen} onClose={() => setCreateOpen(false)} returnFocusTo={createRef} />
    </div>
  );
}
