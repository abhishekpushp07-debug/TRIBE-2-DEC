// Client flags: fetch GET /api/v1/flags, verify the Ed25519 signature, keep the last verified copy (the signed body,
// re-verified on read), fall back to built-in defaults. A failure never turns anything on; the server guards enforce
// regardless. Mirrors mobile/src/flags/index.ts.
import { useSyncExternalStore } from "react";

import { APP_VERSION } from "../generated/flags.js";
import { initialState, isOn, nextState } from "./state.js";
import { verifyFlags } from "./verify.js";

export { isOn };

const CACHE_KEY = "tribe.flags.signed.v1";
let state = initialState;
let started = false;
let inflight = null;
const listeners = new Set();

function set(next) {
  if (next === state) return;
  state = next;
  listeners.forEach((l) => l());
}

async function fetchSigned() {
  const base = process.env.REACT_APP_BACKEND_URL;
  if (!base) return null;
  const res = await fetch(`${base}/api/v1/flags`, { headers: { "x-tribe-app-version": APP_VERSION, "x-tribe-platform": "web" }, cache: "no-store", credentials: "omit" });
  return res.ok ? res.json() : null;
}

function readCache() {
  try {
    const raw = window.localStorage.getItem(CACHE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

async function run() {
  const cached = await verifyFlags(readCache()); // a tampered or untrusted cache is ignored
  let body = null;
  try {
    body = await fetchSigned();
  } catch {
    body = null;
  }
  const fetched = await verifyFlags(body);
  if (fetched) {
    try {
      window.localStorage.setItem(CACHE_KEY, JSON.stringify(body));
    } catch {
      // storage full or blocked: the in-memory state still applies
    }
  }
  set(nextState(state, fetched, cached));
  return state;
}

/** One refresh at a time; concurrent callers share it. */
export function refreshFlags() {
  inflight ??= run().finally(() => {
    inflight = null;
  });
  return inflight;
}

function subscribe(l) {
  listeners.add(l);
  if (!started) {
    started = true;
    void refreshFlags();
  }
  return () => listeners.delete(l);
}

export function useFlags() {
  return useSyncExternalStore(subscribe, () => state, () => state);
}
