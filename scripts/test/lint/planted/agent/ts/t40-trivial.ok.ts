function getName(u: { readonly name: string }): string {
  return u.name;
}
export function greet(u: { readonly name: string }): string {
  return `Hi ${getName(u)}`;
}
export function bye(u: { readonly name: string }): string {
  return `Bye ${getName(u)}`;
}
export function identity(s: string): string {
  return s;
}
