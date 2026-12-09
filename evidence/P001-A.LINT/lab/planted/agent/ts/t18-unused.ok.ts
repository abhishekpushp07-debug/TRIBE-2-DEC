export function render(status: string, _verbose: number): string {
  try {
    return status.toUpperCase();
  } catch {
    return status;
  }
}
