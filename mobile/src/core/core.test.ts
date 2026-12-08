// P006 C, F, I–P (REQ-1506..1513, 1515, 1516): the app's account/session layer and helpers, as plain TypeScript.
import { test } from "node:test";
import assert from "node:assert/strict";
// New modules load softly so a missing one is a failed assertion, not a crash (P005 M).
// eslint-disable-next-line @typescript-eslint/no-require-imports, @typescript-eslint/no-explicit-any
const load = (p: string): any => { try { return require(p); } catch { return {}; } };
const memory = () => { const m = new Map<string, string>(); return { m, getItem: async (k: string) => m.get(k) ?? null, setItem: async (k: string, v: string) => { m.set(k, v); }, removeItem: async (k: string) => { m.delete(k); }, keys: async () => [...m.keys()] }; };

test("I session: every callback is tagged (account, generation) and dropped when stale", async () => {
  const { createSession } = load("./session"); assert.equal(typeof createSession, "function", "createSession is exported");
  const s = createSession({ storage: memory() }); await s.switchTo("acct-a");
  const tag = s.tag(); let ran = 0; const cb = s.guard(tag, () => { ran++; });
  cb(); assert.equal(ran, 1); await s.switchTo("acct-b"); cb(); assert.equal(ran, 1, "stale after the switch");
  assert.equal(s.isCurrent(tag), false); assert.notEqual(s.tag().generation, tag.generation);
});

test("J/K partitions: cache, drafts and queue are keyed by account and generation, persisted with a version, private fields never persisted", async () => {
  const { createPartition } = load("./partition"); assert.equal(typeof createPartition, "function", "createPartition is exported");
  const st = memory(); const cache = createPartition("cache", st, 3, { privateFields: ["secret"] });
  const a1 = { account: "acct-a", generation: 1 }, b2 = { account: "acct-b", generation: 2 };
  await cache.set(a1, "q1", { v: "A data", secret: "A private" }); assert.equal(cache.get(a1, "q1")?.v, "A data");
  assert.equal(cache.get(b2, "q1"), undefined, "B never reads A's partition"); assert.equal(cache.get({ account: "acct-a", generation: 2 }, "q1"), undefined, "a new generation starts empty");
  const raw = [...st.m.entries()]; assert.ok(raw.every(([k]) => /^tribe:cache:v3:/.test(k)), "versioned keys"); assert.ok(raw.every(([, v]) => !v.includes("A private")), "private fields are not persisted");
  const again = createPartition("cache", st, 3, { privateFields: ["secret"] }); await again.load(a1); assert.equal(again.get(a1, "q1")?.v, "A data", "reloads its own partition");
  const newer = createPartition("cache", st, 4); await newer.load(a1); assert.equal(newer.get(a1, "q1"), undefined, "a different schema version is dropped");
  await cache.clearAccount("acct-a"); assert.equal(cache.get(a1, "q1"), undefined); assert.equal([...st.m.keys()].filter((k) => k.includes("acct-a")).length, 0);
});

test("M switch and sign-out run cancel → clear → revalidate → render, in that order, and clear A's cache, drafts, queue and signed links", async () => {
  const { createSession } = load("./session"); const { createPartition } = load("./partition"); assert.equal(typeof createSession, "function");
  const st = memory(); const steps: string[] = []; const parts = ["cache", "drafts", "queue", "links"].map((n) => createPartition(n, st, 1));
  const s = createSession({ storage: st, partitions: parts, onStep: (x: string) => steps.push(x), revalidate: async () => { steps.push("revalidate:work"); } });
  await s.switchTo("acct-a"); const t = s.tag(); for (const p of parts) await p.set(t, "k", { v: 1 });
  let aborted = false; s.signal().addEventListener("abort", () => { aborted = true; });
  steps.length = 0; await s.switchTo("acct-b");
  assert.deepEqual(steps, ["cancel", "clear", "revalidate", "revalidate:work", "render"]); assert.equal(aborted, true, "in-flight requests of A are aborted");
  for (const p of parts) assert.equal(p.get(t, "k"), undefined); assert.equal([...st.m.keys()].filter((k) => k.includes("acct-a")).length, 0);
  steps.length = 0; await s.signOut(); assert.deepEqual(steps, ["cancel", "clear", "revalidate", "revalidate:work", "render"]); assert.equal(s.current(), null);
});

test("N late response: 200 randomized switch timings, 0 accepted by the reducer or the persisted cache (Q-1501)", async () => {
  const { createSession } = load("./session"); const { createPartition } = load("./partition"); assert.equal(typeof createSession, "function");
  let seed = 11; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31); let accepted = 0, own = 0;
  for (let i = 0; i < 200; i++) {
    const st = memory(); const cache = createPartition("cache", st, 1); const s = createSession({ storage: st, partitions: [cache] }); await s.switchTo("acct-a");
    const tag = s.tag(); let state: string | null = null; const release = rnd() * 100, sw = rnd() * 100;
    const events = [{ at: sw, run: async () => { await s.switchTo("acct-b"); } }, { at: release, run: async () => { s.guard(tag, () => { state = "A"; })(); await cache.set(tag, "q", { v: "A" }, s); } }].sort((x, y) => x.at - y.at);
    for (const e of events) await e.run();
    if (release > sw && (state === "A" || cache.get(s.tag(), "q") || [...st.m.keys()].some((k) => k.includes("acct-a")))) accepted++;
    if (release < sw) own++;
  }
  console.log(JSON.stringify({ evidence: "Q-1501 late responses", trials: 200, accepted_after_switch: accepted, released_before_switch: own }));
  assert.equal(accepted, 0);
});

test("L notifications resolve against the current account only; another account's opens a neutral screen", () => {
  const { resolveNotification } = load("./notifications"); assert.equal(typeof resolveNotification, "function", "resolveNotification is exported");
  const cur = { account: "acct-b", generation: 2 };
  assert.deepEqual(resolveNotification({ account: "acct-b", route: { name: "item", id: "n-42" } }, cur), { route: { name: "item", id: "n-42" } });
  assert.deepEqual(resolveNotification({ account: "acct-a", route: { name: "item", id: "n-41" } }, cur), { neutral: true });
  assert.deepEqual(resolveNotification({ account: "acct-b", route: { name: "item", id: "n-1", url: "https://x" } }, cur), { neutral: true }, "only route ids are allowed");
  assert.deepEqual(resolveNotification({ account: "acct-b", route: { name: "item", id: "n-1" } }, null), { neutral: true });
});

test("C deep links carry route ids only and resolve after the account is known", async () => {
  const { parseLink, createLinkGate } = load("./deeplink"); assert.equal(typeof parseLink, "function", "parseLink is exported");
  assert.deepEqual(parseLink("tribe://item/n-42"), { name: "item", id: "n-42" });
  for (const bad of ["tribe://item/n-42?email=a@b.c", "tribe://item/https%3A%2F%2Fevil", "https://evil.example/item/1", "tribe://admin/1", "tribe://item/"]) assert.equal(parseLink(bad), null, bad);
  const gate = createLinkGate(); const opened: object[] = []; gate.open("tribe://item/n-7", (r: { name: string; id: string }) => { opened.push(r); });
  assert.equal(opened.length, 0, "held until the account is known"); gate.accountKnown({ account: "acct-a", generation: 1 }); assert.deepEqual(opened, [{ name: "item", id: "n-7" }]);
  gate.open("tribe://item/n-8", (r: { name: string; id: string }) => opened.push(r)); assert.equal(opened.length, 2, "afterwards immediately");
});

test("F i18n: hi-IN falls back to hi then en; a missing key shows English, never the key name", async () => {
  const { createI18n } = load("./i18n"); assert.equal(typeof createI18n, "function", "createI18n is exported");
  const i = await createI18n("hi-IN"); assert.equal(i.t("home.title"), "ट्राइब"); assert.equal(i.t("test.onlyEnglish"), "Only in English");
  await i.changeLanguage("en"); assert.equal(i.t("home.title"), "Tribe"); assert.equal(i.t("nope.missing"), "", "an unknown key renders empty, not its name");
});

test("O RFC 9457 problems map to failed-state copy keys; unknown codes and network errors get the generic copy", () => {
  const { problemCopy } = load("./problem"); assert.equal(typeof problemCopy, "function", "problemCopy is exported");
  assert.equal(problemCopy({ code: "RATE_LIMITED", status: 429 }), "errors.rateLimited"); assert.equal(problemCopy({ code: "NOT_AUTHENTICATED", status: 401 }), "errors.signedOut");
  assert.equal(problemCopy({ code: "SOMETHING_NEW", status: 500 }), "errors.server"); assert.equal(problemCopy(null), "errors.network");
});

test("P offline: on reconnect only the same authorised intent resumes (same account and generation)", () => {
  const { createIntentQueue } = load("./intents"); assert.equal(typeof createIntentQueue, "function", "createIntentQueue is exported");
  const q = createIntentQueue(); const a = { account: "acct-a", generation: 1 };
  q.add({ kind: "draft.save", id: "d1" }, a); q.add({ kind: "draft.save", id: "d2" }, { account: "acct-a", generation: 1 });
  assert.deepEqual(q.resume({ account: "acct-b", generation: 2 }).map((x: { id: string }) => x.id), [], "another account resumes nothing");
  assert.equal(q.size(), 0, "and the stale intents are dropped, never replayed later");
  q.add({ kind: "draft.save", id: "d3" }, a); assert.deepEqual(q.resume(a).map((x: { id: string }) => x.id), ["d3"]);
});

test("H the stored session decides the start: first run uses the fixture account A, a sign-out stays signed out after a reload", () => {
  const { initialAccount, SIGNED_OUT } = load("./fixtures"); assert.equal(typeof initialAccount, "function", "initialAccount is exported");
  assert.equal(initialAccount(null), "acct-a"); assert.equal(initialAccount("acct-b"), "acct-b"); assert.equal(initialAccount(SIGNED_OUT), null);
  assert.equal(initialAccount("someone-else"), null, "an unknown stored account is treated as signed out");
});
