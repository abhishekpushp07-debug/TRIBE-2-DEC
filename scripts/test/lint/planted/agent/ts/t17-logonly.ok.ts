export function tryRun(fn: () => void): void {
  try {
    fn();
  } catch (error) {
    throw new Error("task failed", { cause: error });
  }
}
