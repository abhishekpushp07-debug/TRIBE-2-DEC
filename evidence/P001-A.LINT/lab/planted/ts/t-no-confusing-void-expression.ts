function log(message: string): void {
  console.log(message);
}
export const result = log("x");
export const run = (): void => log("y");
