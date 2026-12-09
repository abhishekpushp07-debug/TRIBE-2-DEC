// Names come from the passport scan, so they may carry trailing spaces.
export function getUserName(u: { readonly name: string }): string {
  return u.name.trim();
}
