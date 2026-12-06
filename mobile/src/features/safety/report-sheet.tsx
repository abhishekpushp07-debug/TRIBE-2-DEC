// Tribe 19 P1b (CS-133, REQ-119, REQ-131, JRN-97): the report sheet, opened from More → Report on a member's card
// and from a row in Blocked accounts. Category list, an optional note with a counter, Submit; then a neutral thanks
// with the receipt reference. The answer is the same whoever was reported, so the sheet never says more either.
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { StyleSheet, Text, TextInput, View } from "react-native";

import { hairlineWidth, radius, space, type, useColors } from "@/src/design";
import { Button, ErrorText } from "@/src/features/auth/screens";
import { useAuth } from "@/src/features/auth/session";
import { t } from "@/src/i18n";
import { TribePressable } from "@/src/shell/pressable";

import { keys, report } from "./api";
import { CATEGORIES, type Category, NOTE_MAX, noteLength, receiptRef, reportMessageKey } from "./logic";

export function ReportSheet({ testID, handle, onClose }: { testID: string; handle: string; onClose: () => void }) {
  const c = useColors();
  const qc = useQueryClient();
  const account = useAuth().account?.id ?? "";
  const [category, setCategory] = useState<Category | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const n = noteLength(note);

  async function onSubmit() {
    if (!category || n > NOTE_MAX) return;
    setBusy(true);
    setErr(null);
    const r = await report(handle, category, note);
    setBusy(false);
    if (!r.ok) return setErr(t(reportMessageKey(r.problem.status, r.problem.code)));
    setDone(r.data.receipt_id);
    await qc.invalidateQueries({ queryKey: keys.mine(account) });
  }

  const box = [styles.sheet, { borderColor: c.hairline, backgroundColor: c.surface }];
  if (done) {
    return (
      <View testID={`${testID}-done`} accessibilityRole="alert" style={box}>
        <Text testID={`${testID}-thanks`} style={[type.uiStrong, { color: c.textPrimary }]}>{t("safety.report.thanks")}</Text>
        <Text testID={`${testID}-receipt`} style={[type.meta, { color: c.textSecondary }]}>
          {t("safety.report.reference").replace("{ref}", receiptRef(done))}
        </Text>
        <Button testID={`${testID}-close-button`} label={t("action.close")} onPress={onClose} />
      </View>
    );
  }
  return (
    <View testID={testID} accessibilityRole="menu" style={box}>
      <Text style={[type.uiStrong, { color: c.textPrimary }]}>{t("safety.report.title")}</Text>
      <Text style={[type.meta, { color: c.textSecondary }]}>{t("safety.report.body")}</Text>
      <View style={styles.list}>
        {CATEGORIES.map((k) => (
          <TribePressable key={k} testID={`${testID}-category-${k}`} label={t(`safety.category.${k}`)}
            selected={category === k} onPress={() => setCategory(k)}
            style={[styles.option, { borderColor: category === k ? c.accent : c.hairline }]}>
            <Text style={[type.ui, { color: category === k ? c.accent : c.textPrimary }]}>{t(`safety.category.${k}`)}</Text>
          </TribePressable>
        ))}
      </View>
      <Text style={[type.meta, { color: c.textMuted }]}>{t("safety.report.note")}</Text>
      <TextInput testID={`${testID}-note-input`} value={note} onChangeText={setNote} multiline maxLength={NOTE_MAX + 50}
        accessibilityLabel={t("safety.report.note")} placeholder={t("safety.report.notePlaceholder")}
        placeholderTextColor={c.textMuted}
        style={[type.ui, styles.input, { color: c.textPrimary, backgroundColor: c.sunken }]} />
      <Text testID={`${testID}-note-counter`} style={[type.meta, { color: n > NOTE_MAX ? c.danger : c.textMuted, alignSelf: "flex-end" }]}>
        {`${n}/${NOTE_MAX}`}
      </Text>
      <ErrorText testID={`${testID}-error`} text={err} />
      <Button testID={`${testID}-submit-button`} label={t("safety.report.submit")} primary busy={busy}
        disabled={!category || n > NOTE_MAX} onPress={onSubmit} />
      <Button testID={`${testID}-cancel-button`} label={t("relationships.confirm.no")} onPress={onClose} />
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: { borderRadius: radius.card, borderWidth: hairlineWidth * 2, padding: space.m, gap: space.s },
  list: { gap: space.xs },
  option: { minHeight: 44, borderWidth: hairlineWidth * 2, borderRadius: radius.card, paddingHorizontal: space.m, paddingVertical: space.s, justifyContent: "center" },
  input: { minHeight: 96, borderRadius: radius.card, padding: space.m, textAlignVertical: "top" },
});
