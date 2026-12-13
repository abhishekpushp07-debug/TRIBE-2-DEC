export function countdown(n: number): void {
  if (n <= 0) {
    return;
  }
  console.log(n);
  countdown(n - 1);
}
