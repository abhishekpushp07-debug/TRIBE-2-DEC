export type Result = { kind: "ok"; value: number } | { kind: "err"; reason: string };
export function show(r: Result): string {
  switch (r.kind) {
    case "ok": return `ok ${r.value}`;
    case "err": return `err ${r.reason}`;
  }
}
