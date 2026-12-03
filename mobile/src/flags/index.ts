// Client flags (Tribe 5 P4): fetch GET /api/v1/flags, verify the Ed25519 signature, keep the last verified copy,
// fall back to built-in defaults. A failure never turns anything on; the server guards enforce regardless.
import Constants from "expo-constants";
import { useSyncExternalStore } from "react";

import { storage } from "@/src/utils/storage";

import { initialState, isOn, nextState, type FlagState } from "./state";
import { verifyFlags } from "./verify";

export { isOn };
export type { FlagState };

const CACHE_KEY = "tribe.flags.signed.v1";
const APP_VERSION = Constants.expoConfig?.version ?? "0.0.0";
let state: FlagState = initialState;
let started = false;
const listeners = new Set<() => void>();

function set(next: FlagState) {
  if (next === state) return;
  state = next;
  listeners.forEach((l) => l());
}

async function fetchSigned(): Promise<unknown> {
  const base = process.env.EXPO_PUBLIC_BACKEND_URL;
  if (!base) return null;
  const res = await fetch(`${base}/api/v1/flags`, { headers: { "x-tribe-app-version": APP_VERSION }, cache: "no-store" });
  return res.ok ? res.json() : null;
}

function parse(raw: string | null): unknown {
  try {
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export async function refreshFlags(): Promise<FlagState> {
  const cachedBody = await storage.getItem<string | null>(CACHE_KEY, null);
  const cached = verifyFlags(parse(cachedBody)); // a tampered or untrusted cache is ignored
  let body: unknown = null;
  try {
    body = await fetchSigned();
  } catch {
    body = null;
  }
  const fetched = verifyFlags(body);
  if (fetched) await storage.setItem(CACHE_KEY, JSON.stringify(body)); // the signed body, re-verified on read
  set(nextState(state, fetched, cached));
  return state;
}

function subscribe(l: () => void) {
  listeners.add(l);
  if (!started) {
    started = true;
    void refreshFlags();
  }
  return () => listeners.delete(l);
}

export function useFlags(): FlagState {
  return useSyncExternalStore(subscribe, () => state, () => state);
}
