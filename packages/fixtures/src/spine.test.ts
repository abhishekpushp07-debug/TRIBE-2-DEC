// P005 C, D, G (REQ-1402..1406): standard fixtures, the overlap-proving barrier, and the late-response harness.
import { test } from "node:test";
import assert from "node:assert/strict";
// New modules are loaded softly so a missing module shows as a failed assertion ("… is exported"), not a crash (P005 M).
// eslint-disable-next-line @typescript-eslint/no-require-imports, @typescript-eslint/no-explicit-any
const load = (p: string): any => { try { return require(p); } catch { return {}; } };
const { barrier, assertOverlap } = load("./concurrency"); const { STANDARD } = load("./standard");

test("D barrier: n callers are released together, and assertOverlap fails when the intervals did not overlap", async () => {
  assert.equal(typeof barrier, "function", "barrier is exported"); assert.equal(typeof assertOverlap, "function", "assertOverlap is exported");
  const b = barrier(3); const t: { start: number; end: number }[] = [];
  await Promise.all([0, 1, 2].map(async (i) => { const start = performance.now(); await b.arrive(); await new Promise((r) => setTimeout(r, 5 + i)); t.push({ start, end: performance.now() }); }));
  assertOverlap(t);
  assert.throws(() => assertOverlap([{ start: 0, end: 10 }, { start: 10, end: 20 }]), /no overlap/);
});

test("C standard fixtures are synthetic: reserved domains and fake phone ranges only, money in paise, times IST-labelled", () => {
  assert.ok(STANDARD, "STANDARD fixtures are exported"); assert.ok(STANDARD.people.length >= 6);
  for (const p of STANDARD.people as { email: string; phone: string; id: string }[]) { assert.match(p.email, /@example\.invalid$/); assert.match(p.phone, /^\+91 9{5}\d{5}$/); assert.match(p.id, /^[0-9a-f-]{36}$/); }
  for (const r of ["learner", "guardian", "teacher", "staff", "founder", "guest"]) assert.ok(STANDARD.people.some((p: { role: string }) => p.role === r), r);
  for (const o of STANDARD.orders as { amount_paise: number; currency: string }[]) { assert.ok(Number.isSafeInteger(o.amount_paise) && o.amount_paise >= 0); assert.equal(o.currency, "INR"); }
  for (const b of STANDARD.batches as { starts_ist: string }[]) assert.match(b.starts_ist, /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/);
});


test("C/D are exported from the package entry, so suites import them from @tribe/fixtures", () => {
  const idx = load("./index");
  assert.equal(typeof idx.barrier, "function", "barrier is exported from the index"); assert.ok(idx.STANDARD, "STANDARD is exported from the index");
});

test("C the ED03 p041 set: one creator, one buyer, a second buyer on the same device, one expired session, one staff reviewer", () => {
  const s = STANDARD as { creator: { id: string }; buyer: { id: string; device_id: string }; buyer2: { id: string; device_id: string }; expiredSession: { actor_id: string; expires_at: string }; staffReviewer: { id: string; role: string } };
  assert.ok(s.creator && s.buyer && s.buyer2 && s.expiredSession && s.staffReviewer, "all five fixtures exist");
  assert.equal(s.buyer.device_id, s.buyer2.device_id, "the two buyers share one device"); assert.notEqual(s.buyer.id, s.buyer2.id);
  assert.ok(Date.parse(s.expiredSession.expires_at) < Date.parse("2026-01-01T00:00:00Z"), "the session is expired"); assert.equal(s.staffReviewer.role, "staff");
  assert.equal(new Set([s.creator.id, s.buyer.id, s.buyer2.id, s.staffReviewer.id]).size, 4);
});

test("F grant, consent and staff access used after expiry or revocation are refused (clock- and revoke-based helpers)", async () => {
  const f = load("./expiry");
  assert.equal(typeof f.useAfterExpiry, "function", "useAfterExpiry is exported"); assert.deepEqual(f.ALL_KINDS, ["session", "grant", "consent", "staff_access"]);
  let now = Date.parse("2026-12-08T04:30:00Z"); const clock = { now: () => new Date(now), advance: (ms: number) => { now += ms; } };
  const live = new Set(["consent"]); const grant = { expires_at: new Date(now + 60_000) };
  const allowed = { grant: () => clock.now() < grant.expires_at, consent: () => live.has("consent"), staff_access: () => clock.now() < grant.expires_at };
  assert.equal(allowed.grant(), true);
  assert.equal(await f.useAfterExpiry(f.byClock("grant", clock, grant.expires_at), async () => allowed.grant()), false);
  assert.equal(await f.useAfterExpiry(f.byRevoke("consent", async () => { live.delete("consent"); }), async () => allowed.consent()), false);
  assert.equal(await f.useAfterExpiry(f.byClock("staff_access", clock, grant.expires_at), async () => allowed.staff_access()), false);
  assert.throws(() => f.byClock("ticket", clock, grant.expires_at), /unknown kind/);
});
