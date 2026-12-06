// Tribe 9 P4 · Devices (REQ-27): this device first, then the others with label and activity band; rename, End, and
// "Sign out all other devices". Plain and functional (D-35).
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, TextInput, View } from "react-native";

import { hairlineWidth, radius, space, type, useColors } from "@/src/design";
import { t, type StringKey } from "@/src/i18n";
import { TribePressable } from "@/src/shell/pressable";

import type { Problem, Result } from "./api";
import { Group, Page, problemKey } from "./manage";
import { Button, ErrorText } from "./screens";
import { authed } from "./session";

type Device = { id: string; label: string | null; device: string; created: string; last_active: string; current: boolean };
type Page_ = { devices: Device[]; next_cursor: string | null };

export function DevicesScreen() {
  const c = useColors();
  const [items, setItems] = useState<Device[] | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null);

  const fail = (p: Problem) => setError(t(problemKey(p)));
  const fetchPage = (after?: string | null) => authed<Page_>(after ? `/devices?cursor=${encodeURIComponent(after)}` : "/devices");
  const apply = useCallback((r: Result<Page_>, after?: string | null) => {
    if (!r.ok) return fail(r.problem);
    setError(null);
    setItems((old) => (after && old ? [...old, ...r.data.devices] : r.data.devices));
    setCursor(r.data.next_cursor);
  }, []);
  const load = async (after?: string | null) => apply(await fetchPage(after), after);
  useEffect(() => { void fetchPage().then((r) => apply(r)); }, [apply]); // state is set in the callback, not the effect

  const act = async (id: string, run: () => Promise<{ ok: boolean; problem?: Problem }>) => {
    setBusy(id);
    const r = await run();
    setBusy(null);
    if (!r.ok && r.problem && r.problem.status !== 404) return fail(r.problem);
    setEditing(null);
    await load();
  };
  const rename = (id: string, label: string) =>
    act(id, () => authed(`/devices/${encodeURIComponent(id)}`, { method: "PATCH", body: { label } }));
  const end = (id: string) => act(id, () => authed(`/devices/${encodeURIComponent(id)}`, { method: "DELETE" }));
  const endOthers = () => act("others", () => authed("/devices/signout-others", { method: "POST" }));

  const sorted = items ? [...items.filter((d) => d.current), ...items.filter((d) => !d.current)] : [];
  const name = (d: Device) => d.label ?? t(`devices.kind.${["ios", "android", "web"].includes(d.device) ? d.device : "unknown"}` as StringKey);

  return (
    <Page testID="screen-devices" title={t("devices.title")}>
      <ErrorText testID="devices-error" text={error} />
      {items === null ? <ActivityIndicator testID="devices-loading" color={c.textPrimary} /> : (
        <Group>
          {sorted.map((d, i) => (
            <View key={d.id} testID={`device-row-${d.id}`}
              style={[styles.row, i > 0 && { borderTopWidth: hairlineWidth, borderColor: c.hairline }]}>
              <View style={styles.line}>
                <Text testID={`device-name-${d.id}`} style={[type.ui, { color: c.textPrimary, flex: 1 }]}>{name(d)}</Text>
                {d.current ? <Text testID="device-this-device" style={[type.meta, { color: c.accent }]}>{t("devices.thisDevice")}</Text> : null}
              </View>
              <Text testID={`device-band-${d.id}`} style={[type.meta, { color: c.textMuted }]}>
                {t(`devices.band.${d.last_active}` as StringKey)}
              </Text>
              {editing?.id === d.id ? (
                <View style={styles.edit}>
                  <TextInput testID={`device-rename-input-${d.id}`} value={editing.text} autoFocus maxLength={60}
                    accessibilityLabel={t("devices.rename.label")} onChangeText={(text) => setEditing({ id: d.id, text })}
                    onSubmitEditing={() => rename(d.id, editing.text)} returnKeyType="done"
                    style={[type.ui, styles.input, { color: c.textPrimary, backgroundColor: c.sunken }]} />
                  <View style={styles.actions}>
                    <Small testID={`device-rename-save-${d.id}`} label={t("devices.save")} busy={busy === d.id}
                      onPress={() => rename(d.id, editing.text)} />
                    <Small testID={`device-rename-cancel-${d.id}`} label={t("devices.cancel")} onPress={() => setEditing(null)} />
                  </View>
                </View>
              ) : (
                <View style={styles.actions}>
                  <Small testID={`device-rename-${d.id}`} label={t("devices.rename")} onPress={() => setEditing({ id: d.id, text: d.label ?? "" })} />
                  {d.current ? null : (
                    <Small testID={`device-end-${d.id}`} label={t("devices.end")} danger busy={busy === d.id} onPress={() => end(d.id)} />
                  )}
                </View>
              )}
            </View>
          ))}
        </Group>
      )}
      {cursor ? <Button testID="devices-more-button" label={t("devices.more")} onPress={() => load(cursor)} /> : null}
      {sorted.some((d) => !d.current) ? (
        <Button testID="devices-end-others-button" label={t("devices.endOthers")} busy={busy === "others"} onPress={endOthers} />
      ) : null}
    </Page>
  );
}

function Small({ testID, label, onPress, danger, busy }: { testID: string; label: string; onPress: () => void; danger?: boolean; busy?: boolean }) {
  const c = useColors();
  return (
    <TribePressable testID={testID} label={label} onPress={busy ? undefined : onPress} aria-busy={busy || undefined}
      style={[styles.small, { borderColor: c.hairline }]}>
      {busy ? <ActivityIndicator color={danger ? c.danger : c.textPrimary} /> : null}
      <Text style={[type.ui, { color: danger ? c.danger : c.textPrimary }]}>{label}</Text>
    </TribePressable>
  );
}

const styles = StyleSheet.create({
  row: { paddingHorizontal: space.m, paddingVertical: space.m12, gap: space.xs },
  line: { flexDirection: "row", alignItems: "center", gap: space.s },
  actions: { flexDirection: "row", gap: space.s, marginTop: space.xs },
  edit: { gap: space.s, marginTop: space.xs },
  input: { minHeight: 44, borderRadius: radius.control, paddingHorizontal: space.m12 },
  small: { minHeight: 44, paddingHorizontal: space.m12, borderRadius: radius.control, borderWidth: hairlineWidth,
    flexDirection: "row", alignItems: "center", gap: space.xs },
});
