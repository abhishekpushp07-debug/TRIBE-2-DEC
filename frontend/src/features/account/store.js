// The deletion status shared by the banner and the Delete account screen (the web stand-in for mobile's one query
// key per account): every consumer that mounts asks the server again (staleTime 0), concurrent asks share one call,
// and leaving the signed-in state drops it (T9-R1), so one account's status never shows for the next.
import { useEffect, useSyncExternalStore } from "react";

import { getDeletion, remember } from "./api";
import { onLeave, useAuth } from "../auth/session";

const EMPTY = Object.freeze({ account: null, data: null, status: "loading" });
let state = EMPTY;
let inflight = null;
const listeners = new Set();

function set(next) {
  state = next;
  listeners.forEach((l) => l());
}

onLeave(() => {
  inflight = null;
  set(EMPTY);
});

function subscribe(l) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function load(account) {
  if (inflight?.account === account) return inflight.promise;
  if (state.account !== account) set({ ...EMPTY, account });
  const promise = getDeletion().then((r) => {
    if (inflight?.promise === promise) inflight = null;
    if (state.account !== account) return;
    if (r.ok) remember(r.data);
    set(r.ok ? { account, data: r.data, status: "ok" } : { ...state, status: "error" });
  });
  inflight = { account, promise };
  return promise;
}

/** A known answer (request, cancel): shown at once everywhere. */
export function settle(account, d) {
  remember(d);
  set({ account, data: d, status: "ok" });
}

export function useDeletion(on = true) {
  const account = useAuth().account?.id ?? "";
  const s = useSyncExternalStore(subscribe, () => state, () => state);
  useEffect(() => {
    if (on && account) void load(account);
  }, [on, account]);
  const mine = on && account && s.account === account ? s : EMPTY;
  return { ...mine, account, reload: () => load(account), settle: (d) => settle(account, d) };
}
