// Tribe 17 P3 (REQ-17w-6, D-57): an avatar shown from memory only. The bytes come through a read grant in a header
// and stay a Blob in this module's Map (keyed by account and asset id). Each mounted image makes its own object URL
// and revokes it on unmount; leaving signed-in (sign-out, a lost session, an account switch) drops the Map and
// revokes every live URL, so another account never sees this one's photo. Nothing goes to Web Storage, IndexedDB or
// the Cache API, and no grant is ever in a URL.
import { useEffect, useState } from "react";

import { avatarBlob } from "./api";
import { onLeave, useAuth } from "../auth/session";

const blobs = new Map();
const live = new Set();
onLeave(() => {
  blobs.clear();
  for (const u of live) URL.revokeObjectURL(u);
  live.clear();
});

function blobFor(account, assetId) {
  const k = `${account}:${assetId}`;
  if (!blobs.has(k)) blobs.set(k, avatarBlob(assetId).then((b) => b ?? (blobs.delete(k), null)));
  return blobs.get(k);
}

export function AvatarImage({ assetId, size = 72, initial = "", testId }) {
  const account = useAuth().account?.id ?? "";
  const [url, setUrl] = useState(null);
  useEffect(() => {
    if (!account || !assetId) return undefined;
    let made = null;
    let alive = true;
    void blobFor(account, assetId).then((b) => {
      if (!alive || !b) return;
      made = URL.createObjectURL(b);
      live.add(made);
      setUrl(made);
    });
    return () => {
      alive = false;
      setUrl(null);
      if (made) {
        URL.revokeObjectURL(made);
        live.delete(made);
      }
    };
  }, [account, assetId]);
  const box = { width: size, height: size };
  if (assetId && url) {
    return <img data-testid={testId} src={url} alt="" style={box} className="tr-bd-hairline tr-bg-sunken shrink-0 rounded-full border object-cover" />;
  }
  return (
    <div data-testid={`${testId}-placeholder`} aria-hidden="true" style={box}
      className="tr-bd-hairline tr-bg-sunken tr-type-title tr-fg-text-muted flex shrink-0 items-center justify-center rounded-full border">
      {initial.slice(0, 1).toUpperCase()}
    </div>
  );
}
