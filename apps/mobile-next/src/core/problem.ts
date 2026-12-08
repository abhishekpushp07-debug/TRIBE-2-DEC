// P006 O (REQ-1515): RFC 9457 problem codes → the failed state's copy key. Network errors have their own copy.
const MAP: Record<string, string> = { RATE_LIMITED: "errors.rateLimited", NOT_AUTHENTICATED: "errors.signedOut", FORBIDDEN: "errors.noAccess",
  NOT_FOUND: "errors.notFound", VALIDATION_FAILED: "errors.invalid", PAYLOAD_TOO_LARGE: "errors.invalid" };
export function problemCopy(p: { code?: string; status?: number } | null): string {
  if (!p) return "errors.network";
  return (p.code && MAP[p.code]) || "errors.server";
}
