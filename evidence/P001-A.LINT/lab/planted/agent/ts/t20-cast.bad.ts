type User = { readonly name: string };
export function asUser(raw: unknown): User {
  return raw as User;
}
export function angle(raw: unknown): User {
  return <User>raw;
}
