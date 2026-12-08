// P005 C (REQ-1402): the standard synthetic fixture set. Every value is invented: reserved .invalid domains, the
// +91 99999 phone block, fixed UUIDs, money in integer paise with INR, times as IST wall clock (convert with fromIST).
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const person = (n: number, role: string, name: string) => ({ id: id(n), role, name, email: `${name.toLowerCase().replace(/\s+/g, ".")}@example.invalid`, phone: `+91 99999${String(n).padStart(5, "0")}` });
const people = [person(1, "learner", "Asha Test"), person(2, "learner", "Ravi Test"), person(3, "guardian", "Meena Test"), person(4, "teacher", "Kiran Test"),
  person(5, "staff", "Office Test"), person(6, "founder", "Founder Test"), person(7, "guest", "Guest Test"), person(8, "creator", "Creator Test"), person(9, "buyer", "Buyer Test"), person(10, "buyer", "Buyer Two Test")];
const SHARED_DEVICE = "device-test-0001";  // one phone, two buyers: the second-account-on-one-device cases (V3 p011)
export const STANDARD = {
  // ED03 p041: the five fixtures every feature test starts from.
  creator: people[7]!, buyer: { ...people[8]!, device_id: SHARED_DEVICE }, buyer2: { ...people[9]!, device_id: SHARED_DEVICE },
  expiredSession: { actor_id: people[8]!.id, epoch: 1, issued_at: "2025-06-01T04:30:00Z", expires_at: "2025-06-02T04:30:00Z" },
  staffReviewer: people[4]!,
  campus: { id: id(100), name: "Test Campus North", city: "Testpur" },
  people,
  batches: [{ id: id(200), name: "Batch Morning", starts_ist: "2026-12-14 07:00", seats: 30 }, { id: id(201), name: "Batch Evening", starts_ist: "2026-12-14 18:00", seats: 25 }],
  orders: [{ id: id(300), learner: id(1), amount_paise: 450000, currency: "INR" }, { id: id(301), learner: id(2), amount_paise: 0, currency: "INR" }],
} as const;
