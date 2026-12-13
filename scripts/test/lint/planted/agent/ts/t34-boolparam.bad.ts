export function render(status: string, verbose: boolean): string {
  if (verbose) {
    return `Status: ${status} (full)`;
  } else {
    return status;
  }
}
export function renderEarly(status: string, verbose: boolean): string {
  if (verbose) return `Status: ${status} (full)`;
  return status;
}
export const renderArrow = (status: string, verbose: boolean): string => (verbose ? `${status}!` : status);
