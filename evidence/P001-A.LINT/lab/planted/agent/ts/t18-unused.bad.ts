export function render(status: string, verbose: number): string {
  const unused = status.length;
  try {
    return status.toUpperCase();
  } catch (error) {
    return status;
  }
}
