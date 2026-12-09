function scale(value: number, factor: number): number {
  return value * factor;
}
export const a = scale(1, 10);
export const b = scale(2, 10);
export function run(code: string): void {
  eval(code);
}
