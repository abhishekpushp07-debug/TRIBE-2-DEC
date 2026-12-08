// P006 E/U/V: force each of the five states; a virtualised ready list; and the second-account check on one screen.
import { router } from "expo-router";
import { useState } from "react";
import { FlatList, ScrollView, StyleSheet, View } from "react-native";
import { useTranslation } from "react-i18next";
import { FIXTURE_ACCOUNTS, useApp } from "../src/app-state";
import { Button, Screen, STATES, StateView, Txt, type ScreenState } from "../src/ui/kit";
import { space } from "../src/ui/theme";
const ITEMS = Array.from({ length: 200 }, (_, i) => ({ id: `n-${i + 1}`, n: i + 1 }));
export default function Demo() {
  const { t } = useTranslation(); const { session, parts, tag, switchTo, colors } = useApp();
  const [state, setState] = useState<ScreenState>("ready"); const [result, setResult] = useState<string | null>(null);
  const drafts = (tag && (parts.drafts.get(tag, "list") as { count: number } | undefined)?.count) || 0;
  const [, rerender] = useState(0);
  const addDraft = async () => { if (!tag) return; await parts.drafts.set(tag, "list", { count: drafts + 1, text: "draft text stays on the phone" }, session); rerender((n) => n + 1); };
  const slow = () => { if (!tag) return; const tg = tag; setResult(null);
    setTimeout(session.guard(tg, () => { setResult(t("demo.result", { account: tg.account })); void parts.cache.set(tg, "slow", { at: tg.generation }, session); }), 1500); };
  const name = tag ? t(FIXTURE_ACCOUNTS[tag.account as keyof typeof FIXTURE_ACCOUNTS]) : t("settings.signedOut");
  const header = (
    <View>
      <Txt v="label">{t("demo.pick")}</Txt>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm, paddingVertical: space.sm }}>
        {STATES.map((s) => <Button key={s} kind="chip" selected={state === s} label={t(`states.demo.${s}.title`)} onPress={() => setState(s)} testID={`state-${s}`} />)}
      </ScrollView>
      <View style={[st.panel, { borderColor: colors.border, backgroundColor: colors.surface }]}>
        <Txt v="small" muted testID="demo-current">{t("settings.current", { name })}</Txt>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm, marginTop: space.sm }}>
          <Button kind="chip" selected={tag?.account === "acct-a"} label={t("settings.accountA")} onPress={() => void switchTo("acct-a").then(() => setResult(null))} testID="demo-account-a" />
          <Button kind="chip" selected={tag?.account === "acct-b"} label={t("settings.accountB")} onPress={() => void switchTo("acct-b").then(() => setResult(null))} testID="demo-account-b" />
          <Button kind="quiet" label={t("demo.addDraft")} onPress={() => void addDraft()} testID="draft-add" />
          <Button kind="quiet" label={t("demo.slow")} onPress={slow} testID="slow-start" />
        </View>
        <Txt v="small" muted testID="demo-drafts">{t("demo.drafts", { n: drafts })}</Txt>
        {result && <Txt v="small" testID="demo-result">{result}</Txt>}
      </View>
      <StateView screen="demo" state={state} onRetry={() => setState("ready")} />
    </View>
  );
  return (
    <Screen title={t("demo.title")} back={() => (router.canGoBack() ? router.back() : router.replace("/"))} scroll={false}>
      <FlatList data={state === "ready" ? ITEMS : []} keyExtractor={(i) => i.id} ListHeaderComponent={header} initialNumToRender={12} windowSize={5}
        renderItem={({ item }) => <View style={{ paddingVertical: space.md, borderBottomWidth: 1, borderBottomColor: colors.border }}><Txt>{t("demo.sampleItem", { n: item.n })}</Txt></View>} />
    </Screen>
  );
}

const st = StyleSheet.create({ panel: { marginTop: space.md, padding: space.md, borderRadius: 16, borderWidth: 1 } });
