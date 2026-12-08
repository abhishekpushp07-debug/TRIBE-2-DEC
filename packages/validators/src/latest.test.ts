// P005 G (REQ-1406, Q-1403): the late-response guard the Expo app will use (shared logic, Metro-safe, no dependencies).
import { test } from "node:test";
import assert from "node:assert/strict";
// eslint-disable-next-line @typescript-eslint/no-require-imports, @typescript-eslint/no-explicit-any
const { createLatestGate } = ((): any => { try { return require("./latest"); } catch { return {}; } })();

test("G late responses: 200 randomized switch timings, 0 stale responses accepted, fresh ones still accepted", () => {
  assert.equal(typeof createLatestGate, "function", "createLatestGate is exported");
  let seed = 42; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
  let staleAccepted = 0, freshAccepted = 0;
  for (let trial = 0; trial < 200; trial++) {
    const gate = createLatestGate(); const events: { at: number; run: () => void }[] = [];
    const ctxA = `screen-a-${trial}`, ctxB = `screen-b-${trial}`;
    const ta = gate.begin(ctxA); const responseAt = rnd() * 1000, switchAt = rnd() * 1000;
    events.push({ at: switchAt, run: () => { const tb = gate.begin(ctxB); events.push({ at: switchAt + rnd() * 300, run: () => { if (gate.accept(tb)) freshAccepted++; } }); } });
    events.push({ at: responseAt, run: () => { if (gate.accept(ta) && responseAt > switchAt) staleAccepted++; } });
    while (events.length) { events.sort((x, y) => x.at - y.at); events.shift()!.run(); }
  }
  console.log(JSON.stringify({ evidence: "Q-1403", trials: 200, stale_accepted: staleAccepted, fresh_accepted: freshAccepted }));
  assert.equal(staleAccepted, 0); assert.equal(freshAccepted, 200);
});

test("G second account on one device: a mutation queued as A, released after the switch to B, is rejected by the reducer and the persisted cache", () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports, @typescript-eslint/no-explicit-any
  const m = ((): any => { try { return require("./latest"); } catch { return {}; } })();
  assert.equal(typeof m.reduceResponse, "function", "reduceResponse is exported"); assert.equal(typeof m.persistResponse, "function", "persistResponse is exported");
  let seed = 7; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
  let staleInState = 0, staleInCache = 0, freshOk = 0, beforeSwitchOk = 0;
  for (let trial = 0; trial < 200; trial++) {
    let state = m.startAccount("acct-a"); const cache = new Map<string, unknown>();
    const queued = m.ticketFor(state); const late = { ticket: queued, data: { note: "A's result" } };  // the mutation as A is in flight
    const switchAt = rnd() * 1000, releaseAt = rnd() * 1000;
    const events = [
      { at: switchAt, run: () => { state = m.startAccount("acct-b"); cache.clear(); } },  // the switch clears A's cache (V3 p011)
      { at: releaseAt, run: () => { const next = m.reduceResponse(state, late); const wrote = m.persistResponse(cache, state, late);
        if (releaseAt > switchAt) { if (next !== state) staleInState++; if (wrote || cache.size) staleInCache++; }
        else { if (next.data?.note === "A's result" && wrote && cache.get("acct-a")) beforeSwitchOk++; state = next; } } },
    ].sort((x, y) => x.at - y.at);
    for (const e of events) e.run();
    const own = { ticket: m.ticketFor(state), data: { note: "B's result" } };
    if (m.reduceResponse(state, own).data?.note === "B's result" && m.persistResponse(cache, state, own) && cache.get("acct-b") && !cache.has("acct-a")) freshOk++;
  }
  console.log(JSON.stringify({ evidence: "Q-1403 second-account", trials: 200, released_before_switch_accepted: beforeSwitchOk, stale_in_reducer: staleInState, stale_in_cache: staleInCache, fresh_accepted: freshOk }));
  assert.equal(staleInState, 0); assert.equal(staleInCache, 0); assert.equal(freshOk, 200); assert.ok(beforeSwitchOk > 0, "a response released before the switch is still accepted");
});
