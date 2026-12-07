// Tribe 17 P2 (CS-020, REQ-93, JRN-71, JRN-73): Profile → Edit profile.
// Three fields, each with its own audience: Only me, Your campus (after verification), Public (a confirm step;
// shown as unavailable with a reason while the account isn't eligible). Save sends the profile_rev last seen.
// A 409 keeps every typed character and offers Reload. Messages come from problem codes, never from values.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ActivityIndicator, StyleSheet, Text, TextInput, View } from "react-native";

import { hairlineWidth, radius, space, type, useColors } from "@/src/design";
import { Group, Page } from "@/src/features/auth/manage";
import { Button, ErrorText } from "@/src/features/auth/screens";
import { useAuth } from "@/src/features/auth/session";
import { RestrictionNotice } from "@/src/features/safety/restriction-notice";
import { type Refusal, refusalFrom } from "@/src/features/safety/restriction-logic";
import { t, type StringKey } from "@/src/i18n";
import { TribePressable } from "@/src/shell/pressable";

import { getMe, keys, saveMe } from "./api";
import { PhotoRow } from "./photo-row";
import {
  changes, FIELDS, kindAvailable, KINDS, MAX, messageKey, onConflict, onReload, onSaved, start, TEXT_FIELDS,
  type EditState, type FieldName, type Kind,
} from "./logic";

const KIND_LABEL: Record<Kind, StringKey> = {
  owner: "profile.audience.owner", campus: "profile.audience.campus", public: "profile.audience.public",
};

export function EditProfileScreen() {
  const c = useColors();
  const auth = useAuth();
  const account = auth.account?.id ?? "";
  const qc = useQueryClient();
  const me = useQuery({ queryKey: keys.me(account), queryFn: async () => {
    const r = await getMe();
    if (!r.ok) throw r.problem;
    return r.data;
  }, enabled: !!account });
  const [edit, setS] = useState<EditState | null>(null);
  const s = edit ?? (me.data ? start(me.data) : null); // the first load seeds the draft; edits live in `edit`
  const [assented, setAssented] = useState<Set<FieldName>>(new Set());
  const [confirming, setConfirming] = useState<FieldName | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ key: StringKey; field?: FieldName } | null>(null);
  const [saved, setSaved] = useState(false);
  const [refusal, setRefusal] = useState<Refusal | null>(null); // T21 P4b (REQ-199): a 403 restricted answer

  if (me.isError) {
    return (
      <Page testID="profile-edit" title={t("profile.edit")}>
        <ErrorText testID="profile-edit-load-error" text={t("profile.loadFailed")} />
        <Button testID="profile-edit-retry-button" label={t("profile.retry")} onPress={() => me.refetch()} />
      </Page>
    );
  }
  if (!s) {
    return (
      <Page testID="profile-edit" title={t("profile.edit")}>
        <View testID="profile-edit-loading" style={styles.loading}>
          <ActivityIndicator color={c.accent} />
          <Text style={[type.meta, { color: c.textMuted }]}>{t("profile.loading")}</Text>
        </View>
      </Page>
    );
  }

  const eligible = s.server.public_eligible;
  const setField = (f: FieldName, patch: Partial<{ value: string; audience: Kind }>) => {
    setSaved(false);
    setS({ ...s, draft: { ...s.draft, [f]: { ...s.draft[f], ...patch } } });
  };
  const pick = (f: FieldName, k: Kind) => {
    if (!kindAvailable(k, eligible)) return;
    if (k === "public" && s.draft[f].audience !== "public") return setConfirming(f);
    setField(f, { audience: k });
  };
  const save = async () => {
    const body = changes(s.draft, s.server, assented);
    if (Object.keys(body).length === 0) return setSaved(true);
    setBusy(true);
    setMsg(null);
    const r = await saveMe(s.server.profile_rev, body);
    setBusy(false);
    if (r.ok) {
      qc.setQueryData(keys.me(account), r.data);
      setS(onSaved(r.data));
      setAssented(new Set());
      return setSaved(true);
    }
    const rf = refusalFrom(r.problem as never);
    if (rf) return setRefusal(rf); // nothing was saved: the notice says why, the draft stays
    const m = messageKey(r.problem as never);
    if ((r.problem as { code?: string }).code === "profile_conflict") return setS(onConflict(s));
    setMsg(m);
  };
  const reload = async () => {
    setBusy(true);
    const r = await getMe();
    setBusy(false);
    if (!r.ok) return setMsg(messageKey(r.problem as never));
    qc.setQueryData(keys.me(account), r.data);
    setS(onReload(s, r.data));
  };

  return (
    <Page testID="profile-edit" title={t("profile.edit")}>
      <RestrictionNotice capability="profile.edit" refusal={refusal} testID="profile-edit-restricted" />
      {s.reloaded ? <Text testID="profile-reloaded-note" style={[type.meta, { color: c.textMuted }]}>{t("profile.reloaded")}</Text> : null}
      {FIELDS.map((f) => (
        <Group key={f}>
          <View style={styles.field}>
            <Text style={[type.meta, { color: c.textMuted }]}>{t(`profile.field.${f}`)}</Text>
            {f === "avatar" ? (
              <PhotoRow server={s.server} onUpdated={(p) => {
                qc.setQueryData(keys.me(account), p);
                setS({ ...s, server: p }); // the new rev is the base; typed text stays
              }} />
            ) : (
              <TextInput testID={`profile-input-${f}`} value={s.draft[f].value} maxLength={MAX[f as (typeof TEXT_FIELDS)[number]] + 20}
                accessibilityLabel={t(`profile.field.${f}`)} onChangeText={(v) => setField(f, { value: v })}
                style={[type.ui, styles.input, { color: c.textPrimary, backgroundColor: c.sunken }]} />
            )}
            {msg?.field === f ? <ErrorText testID={`profile-error-${f}`} text={t(msg.key)} /> : null}
            <Text style={[type.meta, { color: c.textMuted }]}>{t("profile.audience")}</Text>
            <View style={styles.kinds}>
              {KINDS.map((k) => {
                const on = s.draft[f].audience === k;
                const ok = kindAvailable(k, eligible);
                return (
                  <TribePressable key={k} testID={`profile-audience-${f}-${k}`} label={t(KIND_LABEL[k])}
                    selected={on} disabled={!ok} onPress={() => pick(f, k)}
                    style={[styles.kind, { borderColor: on ? c.accent : c.hairline, backgroundColor: on ? c.sunken : c.surface,
                      opacity: ok ? 1 : 0.5 }]}>
                    <Text style={[type.meta, { color: on ? c.accent : c.textPrimary }]}>{t(KIND_LABEL[k])}</Text>
                  </TribePressable>
                );
              })}
            </View>
            {!eligible ? (
              <Text testID={`profile-public-unavailable-${f}`} style={[type.meta, { color: c.textMuted }]}>
                {t("profile.public.unavailable")}
              </Text>
            ) : null}
            {confirming === f ? (
              <View testID={`profile-public-confirm-${f}`} style={[styles.prompt, { borderColor: c.hairline }]}>
                <Text style={[type.uiStrong, { color: c.textPrimary }]}>{t("profile.public.confirmTitle")}</Text>
                <Text style={[type.meta, { color: c.textSecondary }]}>{t("profile.public.confirmBody")}</Text>
                <Button testID={`profile-public-confirm-yes-${f}`} label={t("profile.public.confirm")} primary onPress={() => {
                  setAssented(new Set([...assented, f]));
                  setField(f, { audience: "public" });
                  setConfirming(null);
                }} />
                <Button testID={`profile-public-confirm-no-${f}`} label={t("profile.public.cancel")} onPress={() => setConfirming(null)} />
              </View>
            ) : null}
          </View>
        </Group>
      ))}
      {msg && !msg.field ? <ErrorText testID="profile-save-error" text={t(msg.key)} /> : null}
      {saved ? <Text testID="profile-saved-note" style={[type.meta, { color: c.accent }]}>{t("profile.saved")}</Text> : null}
      {s.conflict ? (
        <View testID="profile-conflict-prompt" accessibilityRole="alert"
          style={[styles.prompt, { borderColor: c.danger, backgroundColor: c.surface }]}>
          <Text style={[type.ui, { color: c.textPrimary }]}>{t("profile.conflict")}</Text>
          <Button testID="profile-conflict-reload-button" label={t("profile.reload")} onPress={reload} busy={busy} />
        </View>
      ) : null}
      <Button testID="profile-save-button" label={t("profile.save")} primary busy={busy} disabled={s.conflict} onPress={save} />
    </Page>
  );
}

const styles = StyleSheet.create({
  loading: { alignItems: "center", gap: space.s, paddingVertical: space.l },
  field: { padding: space.m, gap: space.s },
  input: { minHeight: 44, borderRadius: radius.control, paddingHorizontal: space.m12 },
  kinds: { flexDirection: "row", flexWrap: "wrap", gap: space.s },
  kind: { minHeight: 36, paddingHorizontal: space.m12, borderRadius: radius.pill, borderWidth: hairlineWidth * 2, justifyContent: "center" },
  prompt: { borderWidth: hairlineWidth * 2, borderRadius: radius.card, padding: space.m, gap: space.s },
});
