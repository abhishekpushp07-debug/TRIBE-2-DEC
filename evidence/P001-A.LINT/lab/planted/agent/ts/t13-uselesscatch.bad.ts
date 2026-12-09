export function parseCount(text: string): number {
  try {
    return Number.parseInt(text, 10);
  } catch (error) {
    throw error;
  }
}
