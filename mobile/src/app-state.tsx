// The app's account layer: fixture accounts (sign-in arrives in P007), the session with its generation, the
// partitions (cache, drafts, upload queue, signed links), language, theme and the network state.
import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import { Platform, useColorScheme } from "react-native";
import NetInfo from "@react-native-community/netinfo";
import { I18nextProvider } from "react-i18next";
import type { i18n as I18n } from "i18next";
import { createSession } from "./core/session";
import { createPartition } from "./core/partition";
import { createLinkGate } from "./core/deeplink";
import { createIntentQueue } from "./core/intents";
import { createI18n } from "./core/i18n";
import { initialAccount, SIGNED_OUT } from "./core/fixtures";
import type { Tag } from "./core/partition";
import { plainKV } from "./platform/kv";
import { secure } from "./platform/secure";
import { palette, type Colors } from "./ui/theme";
export const FIXTURE_ACCOUNTS = { "acct-a": "settings.accountA", "acct-b": "settings.accountB" } as const;
type Mode = "system" | "light" | "dark";
const PREFS = "tribe:prefs:v1";
const parts = { cache: createPartition<object>("cache", plainKV, 1), drafts: createPartition<{ count: number; text?: string }>("drafts", plainKV, 1, { privateFields: ["text"] }),
  queue: createPartition<object>("queue", plainKV, 1), links: createPartition<object>("links", plainKV, 1) };
type Ctx = { ready: boolean; tag: Tag | null; i18n: I18n; lang: string; setLang(l: string): void; mode: Mode; setMode(m: Mode): void; colors: Colors; dark: boolean;
  online: boolean; switchTo(a: keyof typeof FIXTURE_ACCOUNTS): Promise<void>; signOut(): Promise<void>; session: ReturnType<typeof createSession>;
  parts: typeof parts; links: ReturnType<typeof createLinkGate>; intents: ReturnType<typeof createIntentQueue<{ kind: string }>>; fontScale: number; version: number };
const C = createContext<Ctx | null>(null);
export const useApp = () => { const c = useContext(C); if (!c) throw new Error("AppProvider missing"); return c; };
const webParam = (k: string) => (Platform.OS === "web" ? new URLSearchParams(globalThis.location?.search ?? "").get(k) : null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const scheme = useColorScheme(); const [i18n, setI18n] = useState<I18n | null>(null); const [lang, setLangS] = useState("en"); const [mode, setModeS] = useState<Mode>("system");
  const [tag, setTag] = useState<Tag | null>(null); const [ready, setReady] = useState(false); const [online, setOnline] = useState(true); const [version, bump] = useState(0);
  const links = useRef(createLinkGate()).current; const intents = useRef(createIntentQueue<{ kind: string }>()).current;
  const session = useRef(createSession({ storage: plainKV, partitions: Object.values(parts), revalidate: async (t) => { if (t) for (const p of Object.values(parts)) await p.load(t); }, onRender: (t) => { setTag(t); bump((n) => n + 1); } })).current;
  useEffect(() => { (async () => {
    const prefs = JSON.parse((await plainKV.getItem(PREFS)) ?? "{}") as { lang?: string; mode?: Mode };
    const l = prefs.lang ?? "en"; setLangS(l); setModeS(prefs.mode ?? "system"); setI18n(await createI18n(l));
    const acct = initialAccount(await secure.get("tribe.session.account")); if (acct) await session.switchTo(acct); else await session.signOut();
    links.accountKnown(session.current()); setReady(true);
  })(); }, [session, links]);
  useEffect(() => {
    if (Platform.OS !== "web") return NetInfo.addEventListener((s) => setOnline(s.isConnected !== false));
    // The web preview: NetInfo's web module misses Chromium's offline switch, so the browser's own events decide there.
    const w = globalThis as unknown as Window; const on = () => setOnline(true), down = () => setOnline(false);
    w.addEventListener("online", on); w.addEventListener("offline", down); if (w.navigator && !w.navigator.onLine) setOnline(false);
    return () => { w.removeEventListener("online", on); w.removeEventListener("offline", down); };
  }, []);
  const savePrefs = (p: { lang?: string; mode?: Mode }) => void plainKV.getItem(PREFS).then((r) => plainKV.setItem(PREFS, JSON.stringify({ ...JSON.parse(r ?? "{}"), ...p })));
  const dark = mode === "dark" || (mode === "system" && scheme === "dark");
  const value = useMemo<Ctx | null>(() => i18n && {
    ready, tag, i18n, lang, mode, dark, colors: dark ? palette.dark : palette.light, online, session, parts, links, intents, version, fontScale: Number(webParam("fontScale") ?? 1) || 1,
    setLang: (l) => { setLangS(l); void i18n.changeLanguage(l); savePrefs({ lang: l }); },
    setMode: (m) => { setModeS(m); savePrefs({ mode: m }); },
    switchTo: async (a) => { await secure.set("tribe.session.account", a); await session.switchTo(a); },
    signOut: async () => { await secure.set("tribe.session.account", SIGNED_OUT); await session.signOut(); },
  }, [i18n, ready, tag, lang, mode, dark, online, session, links, intents, version]);
  if (!value) return null;
  return <C.Provider value={value}><I18nextProvider i18n={value.i18n}>{children}</I18nextProvider></C.Provider>;
}
