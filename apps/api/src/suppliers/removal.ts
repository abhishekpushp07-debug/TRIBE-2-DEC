// D-225. Each public revision has its own never-reused key. There is no private delete here.
import { isIdempotencyKey } from "../inputs/api.ts";

interface Buckets {
  publicBucket: string;
  privateBucket: string;
}
interface Copy {
  key: string;
  operationKey: string;
}
type Record = Readonly<Copy & { bucket: string }>;
type Origin = Readonly<{ bucket: string; key: string }>;
type Path = Readonly<{ bucket: string; path: string }>;
type State = "pending" | "conflict" | "reconcile-origin" | "reconcile-purge" | "purge-accepted";
type Claim = State | "denied" | "remove" | "purge";
interface Result {
  kind: State | "invalid" | "unavailable";
}
interface Unknown {
  kind: "unknown";
}

interface Source {
  claim: (record: Record) => Promise<Claim>;
  retired: (record: Record) => Promise<boolean>;
  remove: (target: Origin) => Promise<Unknown | (Origin & { kind: "removed" | "absent" })>;
  // Commit the verified origin step and reserve the first purge before returning true.
  advance: (record: Record) => Promise<boolean>;
  purge: (target: Path) => Promise<Unknown | (Path & { kind: "accepted" })>;
}

function prior(state: unknown): Result {
  switch (state) {
    case "pending":
    case "conflict":
    case "reconcile-origin":
    case "reconcile-purge":
    case "purge-accepted":
      return { kind: state };
    default:
      return { kind: "unavailable" };
  }
}

async function removeOrigin(record: Record, { remove, advance }: Source): Promise<boolean> {
  const { bucket, key } = record;
  try {
    const reply = await remove(Object.freeze({ bucket, key }));
    if (reply.kind !== "removed" && reply.kind !== "absent") return false;
    if (reply.bucket !== bucket || reply.key !== key) return false;
    return Object.is(await advance(record), true);
  } catch {
    return false;
  }
}

async function requestPurge({ bucket, key }: Record, purge: Source["purge"]): Promise<Result> {
  const path = "/" + key;
  try {
    const reply = await purge(Object.freeze({ bucket, path }));
    if (reply.kind === "accepted" && reply.bucket === bucket && reply.path === path)
      return { kind: "purge-accepted" };
  } catch {
    return { kind: "reconcile-purge" };
  }
  return { kind: "reconcile-purge" };
}

async function dispatch(record: Record, source: Source): Promise<Result> {
  try {
    const step = await source.claim(record);
    if (step !== "remove" && step !== "purge") return prior(step);
    if (step === "remove") {
      if (!Object.is(await source.retired(record), true)) return { kind: "unavailable" };
      if (!(await removeOrigin(record, source))) return { kind: "reconcile-origin" };
    }
    if (!Object.is(await source.retired(record), true)) return { kind: "unavailable" };
    return await requestPurge(record, source.purge);
  } catch {
    return { kind: "unavailable" };
  }
}

function validBucket(value: string): boolean {
  return typeof value === "string" && /^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/u.test(value);
}

export function publicCopyRemoval({ publicBucket: bucket, privateBucket }: Buckets) {
  if (!validBucket(bucket) || !validBucket(privateBucket) || bucket === privateBucket) {
    throw new Error("Distinct storage buckets required");
  }
  return async (
    { key, operationKey }: Copy,
    { claim, retired, remove, advance, purge }: Source,
  ): Promise<Result> => {
    if (typeof key !== "string" || !/^[a-f0-9]{32}$/u.test(key) || !isIdempotencyKey(operationKey))
      return { kind: "invalid" };
    const record = Object.freeze({ bucket, key, operationKey });
    return dispatch(record, { claim, retired, remove, advance, purge });
  };
}
