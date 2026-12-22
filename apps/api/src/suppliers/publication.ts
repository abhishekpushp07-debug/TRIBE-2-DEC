// D-225. A trusted outbox may prepare only an immutable private derivative.
// The API handles object references and normalized receipts, never pixels.
import { isIdempotencyKey } from "../inputs/api.ts";
import { validDigest } from "./parts.ts";
import { newObjectKey } from "./storage.ts";

interface Buckets {
  publicBucket: string;
  privateBucket: string;
}
interface Image {
  key: string;
  revision: number;
  checksum: string;
}
interface Job extends Image {
  operationKey: string;
  visibility: string;
}
interface Access extends Image {
  authorized: boolean;
  visibility: string;
}
type Record = Readonly<Job & Buckets & { target: string }>;
type Release = Readonly<Record & { output: string }>;
type Transform = Readonly<Image & Buckets & { target: string; acl: "private" }>;
type Grant = Readonly<{ bucket: string; key: string; checksum: string; acl: "public-read" }>;
interface Prepared extends Omit<Transform, "acl"> {
  acl: string;
  kind: "prepared";
  stripped: boolean;
  reencoded: boolean;
  verified: boolean;
  output: string;
}
interface Unknown {
  kind: "unknown";
}
type State = "pending" | "conflict" | "existing" | "reconcile";
type Result = { kind: State | "invalid" | "unavailable" } | { kind: "published"; key: string };

interface Source {
  claim: (candidate: Record) => Promise<State | "dispatch" | "denied">;
  current: (record: Record) => Promise<Access | undefined>;
  prepare: (request: Transform) => Promise<Prepared | Unknown>;
  // Commit the digest and reserve publication before changing any access.
  reserve: (record: Release) => Promise<boolean>;
  expose: (
    grant: Grant,
  ) => Promise<(Omit<Grant, "acl"> & { kind: "public"; acl: string }) | Unknown>;
  // Compare current access and revision atomically. A lost race must retire the target.
  attach: (record: Release) => Promise<boolean>;
}
type Publish = (job: Job, source: Source) => Promise<Result>;

function validBucket(name: string): boolean {
  return typeof name === "string" && /^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/u.test(name);
}

function validJob({ key, checksum, operationKey, revision, visibility }: Job): boolean {
  const publicJob = visibility === "public" && isIdempotencyKey(operationKey);
  const versioned = Number.isSafeInteger(revision) && revision >= 1;
  if (!publicJob || !versioned) return false;
  return typeof key === "string" && /^[a-f0-9]{32}$/u.test(key) && validDigest(checksum);
}

function prior(step: unknown): Result {
  switch (step) {
    case "pending":
    case "existing":
    case "conflict":
    case "reconcile":
      return { kind: step };
    default:
      return { kind: "unavailable" };
  }
}

function sameImage(a: Image, b: Image): boolean {
  return a.key === b.key && a.revision === b.revision && a.checksum === b.checksum;
}

async function eligible(record: Record, current: Source["current"]): Promise<boolean> {
  const live = await current(record);
  if (!live || !Object.is(live.authorized, true)) return false;
  return live.visibility === "public" && sameImage(record, live);
}

function checked(request: Transform, reply: Prepared): boolean {
  const staged = reply.acl === "private" && reply.target === request.target;
  const buckets =
    reply.publicBucket === request.publicBucket && reply.privateBucket === request.privateBucket;
  if (!staged || !buckets || !sameImage(request, reply)) return false;
  return (
    Object.is(reply.stripped, true) &&
    Object.is(reply.reencoded, true) &&
    Object.is(reply.verified, true)
  );
}

async function transform(record: Record, prepare: Source["prepare"]): Promise<Release | undefined> {
  const { publicBucket, privateBucket, key, checksum, revision, target } = record;
  const request: Transform = Object.freeze({
    publicBucket,
    privateBucket,
    key,
    checksum,
    revision,
    target,
    acl: "private",
  });
  const reply = await prepare(request);
  if (reply.kind !== "prepared" || !checked(request, reply)) return;
  const { output } = reply;
  if (!validDigest(output)) return;
  return Object.freeze({ ...record, output });
}

async function promote(release: Release, expose: Source["expose"]): Promise<boolean> {
  const { publicBucket: bucket, target: key, output: checksum } = release;
  const reply = await expose(Object.freeze({ bucket, key, checksum, acl: "public-read" }));
  if (reply.kind !== "public" || reply.acl !== "public-read") return false;
  return reply.bucket === bucket && reply.key === key && reply.checksum === checksum;
}

async function dispatch(record: Record, { claim, current, ...steps }: Source): Promise<Result> {
  try {
    const step = await claim(record);
    if (step !== "dispatch") return prior(step);
    if (!(await eligible(record, current))) return { kind: "unavailable" };
  } catch {
    return { kind: "unavailable" };
  }
  return publish(record, current, steps);
}

async function publish(
  record: Record,
  current: Source["current"],
  { prepare, reserve, expose, attach }: Omit<Source, "claim" | "current">,
): Promise<Result> {
  const uncertain: Result = { kind: "reconcile" };
  try {
    const release = await transform(record, prepare);
    if (!release) return uncertain;
    const reserved = Object.is(await reserve(release), true);
    if (!reserved || !(await eligible(record, current))) return uncertain;
    const visible = await promote(release, expose);
    if (!visible || !Object.is(await attach(release), true)) return uncertain;
    return { kind: "published", key: record.target };
  } catch {
    return uncertain;
  }
}

/** The claim must retain the first candidate on replay, including after a lost receipt. */
export function publicImagePublication({ publicBucket, privateBucket }: Buckets): Publish {
  if (!validBucket(publicBucket) || !validBucket(privateBucket) || publicBucket === privateBucket)
    throw new Error("Distinct storage buckets required");
  return async ({ key, checksum, revision, visibility, operationKey }, source) => {
    const image = { key, checksum, revision, visibility, operationKey };
    if (!validJob(image)) return { kind: "invalid" };
    const target = newObjectKey();
    if (target === key) return { kind: "unavailable" };
    const record = Object.freeze({ ...image, publicBucket, privateBucket, target });
    return dispatch(record, source);
  };
}
