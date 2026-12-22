// P006 O: the Home connection status, through the typed contract client only. Polls gently; rechecks on reconnect.
import { useEffect, useState } from "react";
import { createClient } from "./client.gen";
export type Conn = "checking" | "online" | "degraded" | "offline";
const api = createClient(process.env.EXPO_PUBLIC_BACKEND_URL ?? "");
export async function checkHealth(): Promise<Conn> {
  const r = await api.getHealth({ signal: AbortSignal.timeout(6000) });
  if (r.kind === "no-network") return "offline";
  return r.kind === "value" && r.value.ok && r.value.db ? "online" : "degraded";
}
export function useHealth(online: boolean, every = 20_000): Conn {
  const [s, set] = useState<Conn>("checking");
  useEffect(() => {
    if (!online) { set("offline"); return; }
    let live = true; const run = async () => { const v = await checkHealth(); if (live) set(v); };
    set("checking"); void run(); const t = setInterval(run, every); return () => { live = false; clearInterval(t); };
  }, [online, every]);
  return s;
}
