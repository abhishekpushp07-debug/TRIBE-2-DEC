// Devices (mirrors mobile devices.tsx, REQ-3): this device first, then the others with label and activity band;
// rename, End, and "Sign out all other devices". Plain and functional (D-35).
import { useCallback, useEffect, useState } from "react";

import { Group, Loading, Page, Small, input, problemKey, useReturnFocus } from "./manage";
import { authed } from "./session";
import { Button, ErrorText } from "./ui";
import { t } from "../../i18n";

const kind = (d) => t(`devices.kind.${["ios", "android", "web"].includes(d.device) ? d.device : "unknown"}`);
const fetchPage = (after) => authed(after ? `/devices?cursor=${encodeURIComponent(after)}` : "/devices");

export function DevicesScreen() {
  const [items, setItems] = useState(null);
  const [cursor, setCursor] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(null);
  const [editing, setEditing] = useState(null);
  const refocus = useReturnFocus();

  const apply = useCallback((r, after) => {
    if (!r.ok) return setError(t(problemKey(r.problem)));
    setError(null);
    setItems((old) => (after && old ? [...old, ...r.data.devices] : r.data.devices));
    setCursor(r.data.next_cursor);
  }, []);
  const load = async (after) => apply(await fetchPage(after), after);
  useEffect(() => {
    let live = true;
    void fetchPage().then((r) => live && apply(r));
    return () => { live = false; };
  }, [apply]);

  const act = async (id, run) => {
    setBusy(id);
    const r = await run();
    setBusy(null);
    if (!r.ok && r.problem.status !== 404) return setError(t(problemKey(r.problem)));
    refocus(`device-rename-${editing?.id ?? items?.find((d) => d.current)?.id}`); // the pressed control may be gone
    setEditing(null);
    await load();
  };
  const rename = (id, label) => act(id, () => authed(`/devices/${encodeURIComponent(id)}`, { method: "PATCH", body: { label } }));
  const end = (id) => act(id, () => authed(`/devices/${encodeURIComponent(id)}`, { method: "DELETE" }));
  const endOthers = () => act("others", () => authed("/devices/signout-others", { method: "POST" }));
  const cancel = (id) => { setEditing(null); refocus(`device-rename-${id}`); };

  const sorted = items ? [...items.filter((d) => d.current), ...items.filter((d) => !d.current)] : [];

  return (
    <Page testId="screen-devices" title={t("devices.title")}>
      <ErrorText testId="devices-error" text={error} />
      {items === null ? <Loading testId="devices-loading" /> : (
        <Group testId="devices-list">
          {sorted.map((d, i) => (
            <li key={d.id} data-testid={`device-row-${d.id}`} className={`flex flex-col gap-1 px-4 py-3 ${i > 0 ? "tr-bd-hairline border-t" : ""}`}>
              <div className="flex items-center gap-2">
                <span data-testid={`device-name-${d.id}`} className="tr-type-ui tr-fg-text-primary min-w-0 flex-1 break-words">{d.label ?? kind(d)}</span>
                {d.current ? <span data-testid="device-this-device" className="tr-type-meta tr-fg-accent">{t("devices.thisDevice")}</span> : null}
              </div>
              <span data-testid={`device-band-${d.id}`} className="tr-type-meta tr-fg-text-muted">{t(`devices.band.${d.last_active}`)}</span>
              {editing?.id === d.id ? (
                <form className="mt-1 flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); rename(d.id, editing.text); }}>
                  <input data-testid={`device-rename-input-${d.id}`} value={editing.text} autoFocus maxLength={60}
                    aria-label={t("devices.rename.label")} enterKeyHint="done" onChange={(e) => setEditing({ id: d.id, text: e.target.value })}
                    className={`${input} min-h-11`} />
                  <div className="flex flex-wrap gap-2">
                    <Small testId={`device-rename-save-${d.id}`} label={t("devices.save")} busy={busy === d.id} onClick={() => rename(d.id, editing.text)} />
                    <Small testId={`device-rename-cancel-${d.id}`} label={t("devices.cancel")} onClick={() => cancel(d.id)} />
                  </div>
                </form>
              ) : (
                <div className="mt-1 flex flex-wrap gap-2">
                  <Small testId={`device-rename-${d.id}`} label={t("devices.rename")} onClick={() => setEditing({ id: d.id, text: d.label ?? "" })} />
                  {d.current ? null : <Small testId={`device-end-${d.id}`} label={t("devices.end")} danger busy={busy === d.id} onClick={() => end(d.id)} />}
                </div>
              )}
            </li>
          ))}
        </Group>
      )}
      {cursor ? <Button testId="devices-more-button" label={t("devices.more")} onClick={() => load(cursor)} /> : null}
      {sorted.some((d) => !d.current) ? (
        <Button testId="devices-end-others-button" label={t("devices.endOthers")} busy={busy === "others"} onClick={endOthers} />
      ) : null}
    </Page>
  );
}
