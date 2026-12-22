import { hash } from "node:crypto";
import { types } from "node:util";

export interface Source {
  readonly channel: string;
  readonly merchant: string;
  readonly authenticate: (bytes: Uint8Array, signature: string) => boolean;
  readonly decode: (body: unknown) => unknown;
}

// The constructor is discoverable through the prototype, but this token never leaves the module.
const authority = Symbol();

class VerifiedEvent {
  readonly #issued = true;
  readonly channel: string;
  readonly merchant: string;
  readonly eventId: string;
  readonly kind: string;
  readonly ref: string;
  readonly digest: string;

  constructor(token: symbol, data: Record<keyof VerifiedEvent, string>) {
    if (token !== authority) throw new TypeError("Expected a verified event");
    this.channel = data.channel;
    this.merchant = data.merchant;
    this.eventId = data.eventId;
    this.kind = data.kind;
    this.ref = data.ref;
    this.digest = data.digest;
    Object.freeze(this);
  }

  static readonly has = (value: unknown): value is VerifiedEvent =>
    typeof value === "object" && value !== null && #issued in value;
}

export type { VerifiedEvent };
export const isVerified = VerifiedEvent.has;

function identifier(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9_.:-]{1,128}$/u.test(value);
}

function field(record: object, name: string): string | null {
  const property = Object.getOwnPropertyDescriptor(record, name);
  if (property === undefined || !Object.hasOwn(property, "value")) return null;
  const value: unknown = property.value;
  return identifier(value) ? value : null;
}

function isRecord(value: unknown): value is object {
  if (typeof value !== "object" || value === null) return false;
  return !types.isProxy(value) && !Array.isArray(value) && Reflect.ownKeys(value).length === 4;
}

function facts(value: unknown, merchant: string) {
  if (!isRecord(value) || field(value, "merchant") !== merchant) return null;
  const eventId = field(value, "eventId");
  const kind = field(value, "kind");
  const ref = field(value, "ref");
  if (eventId === null || kind === null || ref === null) return null;
  return { eventId, kind, ref };
}

function inspect(
  source: Source,
  snapshot: Uint8Array,
  signature: string,
): VerifiedEvent | "rejected" {
  try {
    const { channel, merchant } = source;
    if (!identifier(channel) || !identifier(merchant)) return "rejected";
    const valid: unknown = source.authenticate(new Uint8Array(snapshot), signature);
    if (valid !== true) return "rejected";
    // Preserve any BOM so the JSON parser rejects it instead of silently removing it.
    const text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(snapshot);
    const body: unknown = JSON.parse(text);
    const details = facts(source.decode(body), merchant);
    if (details === null) return "rejected";
    const digest = hash("sha256", snapshot);
    return new VerifiedEvent(authority, { channel, merchant, ...details, digest });
  } catch {
    // Neither parser diagnostics nor supplier exceptions are safe to disclose.
    return "rejected";
  }
}

function validBody(bytes: unknown): bytes is Uint8Array {
  return types.isUint8Array(bytes) && bytes.byteLength >= 1 && bytes.byteLength <= 65_536;
}

export function verifyEvent(
  source: Source,
  bytes: Uint8Array,
  signature: string,
): VerifiedEvent | null {
  if (
    !validBody(bytes) ||
    typeof signature !== "string" ||
    !/^[!-~](?:[ -~]*[!-~])?$/u.test(signature)
  )
    return null;
  const event = inspect(source, new Uint8Array(bytes), signature);
  return event === "rejected" ? null : event;
}
