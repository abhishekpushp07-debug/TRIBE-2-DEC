// Outbox boundary only. The claim must commit before any supplier call starts.
import { isIdempotencyKey } from "../inputs/api.ts";
import {
  verifyParts,
  type Checked,
  type Failure,
  type Manifest,
  type Page,
  type Target,
  type Upload,
} from "./parts.ts";

export interface Bound {
  target: Target;
  plan: Checked;
}
export interface Job extends Upload {
  operationKey: string;
}
export type List = (request: Target & { after: number }) => Promise<Target & Page>;
type State = "complete" | "pending" | "conflict" | "reconcile";
export type Outcome = Failure | { kind: State };
type Receipt = { kind: "confirmed"; bucket: string; key: string } | { kind: "unknown" };
type Verified = Extract<Manifest, { kind: "manifest" }>;
type Request = Readonly<
  Omit<Verified, "parts"> & { parts: readonly Readonly<Verified["parts"][number]>[] }
>;

export interface Completion {
  claim: (record: Readonly<Job & Target>) => Promise<"dispatch" | State | "denied">;
  list: List;
  current: (manifest: Request) => Promise<boolean>;
  complete: (manifest: Request) => Promise<Receipt>;
}

function prior(state: unknown): Outcome {
  switch (state) {
    case "complete":
    case "pending":
    case "conflict":
    case "reconcile":
      return { kind: state };
    default:
      return { kind: "unavailable" };
  }
}

// A lost response may mean the object is already complete.
async function attempt(request: Request, complete: Completion["complete"]): Promise<Outcome> {
  try {
    const reply = await complete(request);
    if (
      reply.kind === "confirmed" &&
      reply.bucket === request.bucket &&
      reply.key === request.key
    ) {
      return { kind: "complete" };
    }
  } catch {
    return { kind: "reconcile" };
  }
  return { kind: "reconcile" };
}

export async function dispatch(
  { target, plan, read }: Bound & { read: (after: number) => Promise<Page | undefined> },
  { operationKey, bytes }: Job,
  { claim, current, complete }: Completion,
): Promise<Outcome> {
  if (!isIdempotencyKey(operationKey)) return { kind: "invalid" };
  const checksums = Object.freeze(plan.expected);
  try {
    const status = await claim(Object.freeze({ ...target, operationKey, bytes, checksums }));
    if (status !== "dispatch") return prior(status);
    const manifest = await verifyParts(plan, target, read);
    if (manifest.kind !== "manifest") return manifest;
    for (const part of manifest.parts) Object.freeze(part);
    Object.freeze(manifest.parts);
    const request = Object.freeze(manifest);
    if (!Object.is(await current(request), true)) return { kind: "unavailable" };
    return await attempt(request, complete);
  } catch {
    return { kind: "unavailable" };
  }
}
