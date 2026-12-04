// The "Tools" row on Profile (mirrors mobile tools-row.tsx). It opens AItools in a new tab, with no opener and no
// referrer, and passes no identity (REQ-14).
import { useEffect, useState } from "react";

import { rowState, strings } from "./link";
import { APP_VERSION } from "../../generated/flags.js";
import { isOn, useFlags } from "../../flags";
import { Icon } from "../../shell/parts";

async function fetchLink() {
  try {
    const res = await fetch(`${process.env.REACT_APP_BACKEND_URL}/api/v1/integrations/aitools-link`, {
      headers: { "x-tribe-app-version": APP_VERSION, "x-tribe-platform": "web" },
      credentials: "omit",
      cache: "no-store",
    });
    if (res.status === 404) return { url: null }; // the server says the link is off
    if (!res.ok) return "error";
    return await res.json();
  } catch {
    return "error";
  }
}

function RowText({ unavailable }) {
  return (
    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
      <span className="tr-type-ui-strong tr-fg-text-primary">{strings.title}</span>
      <span data-testid={unavailable ? "profile-tools-unavailable" : "profile-tools-subtitle"} className="tr-type-meta tr-fg-text-secondary">
        {unavailable ? strings.unavailable : strings.subtitle}
      </span>
    </span>
  );
}

export function ToolsRow() {
  const flagOn = isOn(useFlags(), "aitools.link");
  const [link, setLink] = useState(undefined);

  useEffect(() => {
    let live = true;
    if (flagOn) fetchLink().then((l) => live && setLink(l)); // flag off: rowState hides the row whatever `link` holds
    return () => {
      live = false;
    };
  }, [flagOn]);

  const row = rowState(flagOn, link);
  if (row.kind === "hidden") return null;
  const rowClass = "flex min-h-12 items-center gap-3 rounded-[var(--radius-control)] py-2";
  return (
    <div className="tr-bg-ground tr-bd-hairline border-t px-4 pb-[calc(env(safe-area-inset-bottom)+16px)] pt-2">
      {row.kind === "link" ? (
        <a data-testid="profile-tools-row" href={row.url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer"
          aria-describedby="profile-tools-hint" className={`tr-press tr-hover ${rowClass}`}>
          <RowText unavailable={false} />
          <span id="profile-tools-hint" className="sr-only">{strings.a11yHint}</span>
        </a>
      ) : (
        <div data-testid="profile-tools-row" className={rowClass}>
          <RowText unavailable />
          <Icon name="unavailable" className="tr-fg-text-muted" />
        </div>
      )}
    </div>
  );
}
