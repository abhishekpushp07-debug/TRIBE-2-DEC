// The feature binds its verified session and asset revision to current().
import type { Target } from "./parts.ts";

export interface PartHeaders {
  readonly "content-length": string;
  readonly "x-amz-checksum-sha256": string;
}

interface PartRequest extends Target {
  partNumber: number;
  expiresIn: number;
  headers: PartHeaders;
}

type Request = Readonly<PartRequest>;
export interface Signing {
  current: (part: Request) => Promise<boolean>;
  sign: (part: Request) => Promise<string>;
}
export type Sign = (part: Request) => Promise<string | undefined>;

// A callback from JavaScript can still produce a truthy non-boolean.
function approved(decision: unknown): boolean {
  return decision === true;
}

/** Never reuse an earlier decision across a listing, a retry or the wait for a link. */
export function liveSigner({ current, sign }: Signing): Sign {
  return async (request) => {
    const part = Object.freeze(request);
    if (!approved(await current(part))) return;
    const url = await sign(part);
    return approved(await current(part)) ? url : undefined;
  };
}
