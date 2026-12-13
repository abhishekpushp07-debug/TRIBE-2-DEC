export function render(status: string, mode: "brief" | "full"): string {
  return mode === "full" ? `Status: ${status} (full)` : status;
}
export function isBlank(status: string): boolean {
  return status.trim() === "";
}
