export function coerce(value: string, n: number): readonly [boolean, number, string] {
  return [!!value, +value, "" + n];
}
