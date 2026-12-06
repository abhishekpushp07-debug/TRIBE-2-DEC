// Tribe 20 P1 (CS-136; REQ-161, REQ-162, REQ-165): the case read carries only the note count. "Show reporter notes"
// makes the purpose-coded evidence read (`review`), which the server audits. The notes live in this component's state
// only: never in the query cache, never on disk, and gone when the case screen closes.
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { hairlineWidth, radius, space, type, useColors } from "@/src/design";
import { Button, ErrorText } from "@/src/features/auth/screens";
import { t, tMaybe } from "@/src/i18n";

import { readEvidence } from "./console-api";
import type { Evidence } from "./console-logic";

export function ReporterNotes({ caseId, count }: { caseId: string; count: number }) {
  const c = useColors();
  const [notes, setNotes] = useState<Evidence["notes"] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const show = async () => {
    setBusy(true);
    setError(null);
    const r = await readEvidence(caseId);
    setBusy(false);
    if (r.ok) setNotes(r.data.notes);
    else setError(t(r.problem.status === 404 ? "safety.console.lost" : "safety.console.notesFailed"));
  };

  return (
    <View testID="moderation-reporter-notes" style={{ gap: space.s }}>
      <Text style={[type.uiStrong, { color: c.textPrimary }]}>{t("safety.console.notes")}</Text>
      <Text testID="moderation-note-count" style={[type.meta, { color: c.textMuted }]}>
        {count ? t("safety.console.noteCount").replace("{n}", String(count)) : t("safety.console.noNotes")}
      </Text>
      {count && notes === null ? (
        <Button testID="moderation-show-notes-button" label={t("safety.console.showNotes")} onPress={show} busy={busy} />
      ) : null}
      <ErrorText testID="moderation-notes-error" text={error} />
      {notes ? (
        <>
          {notes.map((n, i) => (
            <View key={`${n.received_at}-${i}`} testID={`moderation-case-note-${i}`}
              style={[styles.card, { backgroundColor: c.sunken, borderColor: c.hairline }]}>
              <Text style={[type.meta, { color: c.textMuted }]}>{tMaybe(`safety.category.${n.category}`, n.category)}</Text>
              <Text style={[type.ui, { color: c.textPrimary }]}>{n.note}</Text>
            </View>
          ))}
          <Button testID="moderation-hide-notes-button" label={t("safety.console.hideNotes")} onPress={() => setNotes(null)} />
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.card, borderWidth: hairlineWidth * 2, padding: space.m, gap: space.s },
});
