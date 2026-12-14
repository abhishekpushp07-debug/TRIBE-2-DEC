type User = { readonly name: string };
export function toUser(raw: string): User {
  return raw as unknown as User;
}
