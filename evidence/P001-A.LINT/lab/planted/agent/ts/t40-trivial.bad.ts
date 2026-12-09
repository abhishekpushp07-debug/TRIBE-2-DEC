function getName(u: { readonly name: string }): string {
  return u.name;
}
export function greet(u: { readonly name: string }): string {
  return `Hi ${getName(u)}`;
}
