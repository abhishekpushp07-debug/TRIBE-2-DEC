export function tryRun(fn: () => void): void {
  try {
    fn();
  } catch (error) {
    console.error(error);
  }
}
