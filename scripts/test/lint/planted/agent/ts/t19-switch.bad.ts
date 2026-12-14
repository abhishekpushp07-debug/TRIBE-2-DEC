type Upload = { kind: "queued" } | { kind: "sent"; bytes: number } | { kind: "failed"; reason: string };
export function label(u: Upload): string {
  switch (u.kind) {
    case "queued":
      return "Queued";
    case "sent":
      return `Sent ${String(u.bytes)}`;
  }
  return "?";
}
export function label2(u: Upload): string {
  switch (u.kind) {
    case "queued":
      return "Queued";
    case "sent":
      return "Sent";
    default:
      return "Other";
  }
}
