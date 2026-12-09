export function same(text: string, flag: boolean): readonly [string, boolean] {
  return [String(text), Boolean(flag)];
}
