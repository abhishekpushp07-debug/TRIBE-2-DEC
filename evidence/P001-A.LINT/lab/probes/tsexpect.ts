export function width(): number {
  // @ts-expect-error the value is a string on purpose, to probe ban-ts-comment
  const n: number = "wide";
  return n;
}
