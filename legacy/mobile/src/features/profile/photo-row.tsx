// Tribe 17 P3 (REQ-95..REQ-97, JRN-74, JRN-75): the photo row in Edit profile. Choose (with a short reason before
// the system permission prompt; a denial offers Open Settings, and the rest of the screen keeps working), the
// upload steps, the result, and Remove. On any failure the current photo stays and the message says so.
import * as ImagePicker from "expo-image-picker";
import { useState } from "react";
import { Linking, StyleSheet, Text, View } from "react-native";

import { space, type, useColors } from "@/src/design";
import { Button, ErrorText } from "@/src/features/auth/screens";
import { t, type StringKey } from "@/src/i18n";
import { RestrictionNotice } from "@/src/features/safety/restriction-notice";
import { type Refusal, refusalFrom } from "@/src/features/safety/restriction-logic";

import { removeAvatar, uploadAvatar } from "./api";
import { AvatarImage } from "./avatar-image";
import { avatarId, photoMessageKey, type PhotoStep, type Profile } from "./logic";

type Perm = "unknown" | "explain" | "blocked";

export function PhotoRow({ server, onUpdated }: { server: Profile; onUpdated: (p: Profile) => void }) {
  const c = useColors();
  const [step, setStep] = useState<PhotoStep>("idle");
  const [perm, setPerm] = useState<Perm>("unknown");
  const [err, setErr] = useState<StringKey | null>(null);
  const [note, setNote] = useState<StringKey | null>(null);
  const [refusal, setRefusal] = useState<Refusal | null>(null); // T21 P4b (REQ-199)
  const current = avatarId(server.fields.avatar?.value);
  const busy = step === "uploading" || step === "checking";

  const pick = async () => {
    setErr(null);
    setNote(null);
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 1, allowsEditing: false, exif: false });
    if (res.canceled || !res.assets?.[0]) return;
    const a = res.assets[0];
    const blob = await (await fetch(a.uri)).blob();
    const kind = a.mimeType || blob.type || "image/jpeg";
    const r = await uploadAvatar(blob, kind, server.profile_rev, setStep);
    if (r.ok) {
      setStep("done");
      setNote("profile.photo.done");
      return onUpdated(r.data);
    }
    setStep("failed");
    const rf = refusalFrom(r.problem as never);
    if (rf) return setRefusal(rf); // the current photo stays; the notice says why
    setErr(photoMessageKey(r.problem as never));
  };

  const choose = async () => {
    const p = await ImagePicker.getMediaLibraryPermissionsAsync();
    if (p.granted) return pick();
    if (!p.canAskAgain) return setPerm("blocked");
    setPerm("explain");
  };

  const ask = async () => {
    const p = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (p.granted) {
      setPerm("unknown");
      return pick();
    }
    setPerm(p.canAskAgain ? "explain" : "blocked");
  };

  const remove = async () => {
    setErr(null);
    setNote(null);
    const r = await removeAvatar(server.profile_rev);
    if (r.ok) {
      setNote("profile.photo.removed");
      return onUpdated(r.data);
    }
    const rf = refusalFrom(r.problem as never);
    if (rf) return setRefusal(rf);
    setErr(photoMessageKey(r.problem as never));
  };

  return (
    <View testID="profile-photo-row" accessibilityLabel={t("profile.photo")} style={styles.row}>
      <RestrictionNotice capability="profile.avatar" refusal={refusal} testID="profile-photo-restricted" />
      <View style={styles.head}>
        <AvatarImage testID="profile-photo-image" assetId={current} size={72}
          initial={typeof server.fields.display_name?.value === "string" ? server.fields.display_name.value : ""} />
        <View style={{ flex: 1, gap: space.xxs }}>
          {!current ? <Text testID="profile-photo-none" style={[type.ui, { color: c.textSecondary }]}>{t("profile.photo.none")}</Text> : null}
          {busy ? (
            <Text testID={`profile-photo-step-${step}`} accessibilityLiveRegion="polite" style={[type.meta, { color: c.accent }]}>
              {t(step === "uploading" ? "profile.photo.uploading" : "profile.photo.checking")}
            </Text>
          ) : null}
          {note ? <Text testID="profile-photo-note" style={[type.meta, { color: c.accent }]}>{t(note)}</Text> : null}
          <Text style={[type.meta, { color: c.textMuted }]}>{t("profile.photo.note")}</Text>
        </View>
      </View>
      {perm === "explain" ? (
        <View testID="profile-photo-permission-explain" style={{ gap: space.s }}>
          <Text style={[type.meta, { color: c.textSecondary }]}>{t("profile.photo.permissionWhy")}</Text>
          <Button testID="profile-photo-permission-continue" label={t("profile.photo.permissionContinue")} primary onPress={ask} />
        </View>
      ) : null}
      {perm === "blocked" ? (
        <View testID="profile-photo-permission-blocked" style={{ gap: space.s }}>
          <ErrorText testID="profile-photo-permission-denied" text={t("profile.photo.permissionDenied")} />
          <Button testID="profile-photo-open-settings" label={t("profile.photo.openSettings")} onPress={() => Linking.openSettings()} />
        </View>
      ) : null}
      {err ? <ErrorText testID="profile-photo-error" text={t(err)} /> : null}
      <Button testID="profile-photo-choose-button" label={t("profile.photo.choose")} busy={busy} onPress={choose} />
      {current ? <Button testID="profile-photo-remove-button" label={t("profile.photo.remove")} disabled={busy} onPress={remove} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { gap: space.s },
  head: { flexDirection: "row", gap: space.m, alignItems: "center" },
});
