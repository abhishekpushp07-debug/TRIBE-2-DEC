// P001-A.N R3 step 1. Only a committed reservation can open a private upload.
import { isIdempotencyKey } from "../inputs/api.ts";
import { checkedInventory, type Failure, type Upload } from "./parts.ts";

type Input = Pick<Upload, "bytes" | "checksums"> & { operationKey: string };
type Reserved = Readonly<Input & { bucket: string; key: string }>;
type Decision = "existing" | "pending" | "conflict" | "reconcile";
type Result = Failure | { kind: Decision } | ({ kind: "created" } & Upload);
type Reply =
  { kind: "unknown" } | { kind: "created"; bucket: string; key: string; uploadId: string };

export interface Source {
  claim: (proposal: Reserved) => Promise<Decision | "dispatch" | "denied">;
  current: (reservation: Reserved) => Promise<boolean>;
  create: (target: { bucket: string; key: string; acl: "private" }) => Promise<Reply>;
}

function previous(decision: unknown): Result {
  switch (decision) {
    case "existing":
    case "pending":
    case "conflict":
    case "reconcile":
      return { kind: decision };
    default:
      return { kind: "unavailable" };
  }
}

function validUploadId(value: unknown): value is string {
  return typeof value === "string" && value.trim() !== "" && !/\p{Cc}/u.test(value);
}

async function send(
  { bucket, key, bytes, checksums }: Reserved,
  create: Source["create"],
): Promise<Result> {
  try {
    const reply = await create({ bucket, key, acl: "private" });
    if (reply.kind === "created" && reply.bucket === bucket && reply.key === key) {
      const { uploadId } = reply;
      if (validUploadId(uploadId)) return { kind: "created", key, uploadId, bytes, checksums };
    }
  } catch {
    return { kind: "reconcile" };
  }
  return { kind: "reconcile" };
}

/** Compare the original body on replay. The new candidate key is only for a first claim. */
export function starter(privateOrigin: (bucket: string) => string, newObjectKey: () => string) {
  return async (
    bucket: string,
    { operationKey, bytes, checksums }: Input,
    { claim, current, create }: Source,
  ): Promise<Result> => {
    privateOrigin(bucket);
    if (!isIdempotencyKey(operationKey)) return { kind: "invalid" };
    const plan = checkedInventory({ bytes, checksums });
    if (!plan) return { kind: "invalid" };
    const record = Object.freeze({
      operationKey,
      bucket,
      key: newObjectKey(),
      bytes,
      checksums: Object.freeze(plan.expected),
    });
    try {
      const decision = await claim(record);
      if (decision !== "dispatch") return previous(decision);
      if (!Object.is(await current(record), true)) return { kind: "unavailable" };
      return await send(record, create);
    } catch {
      return { kind: "unavailable" };
    }
  };
}
