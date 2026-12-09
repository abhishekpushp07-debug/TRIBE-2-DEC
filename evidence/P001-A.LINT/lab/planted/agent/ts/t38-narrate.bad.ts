// Get user name
export function getUserName(u: { readonly name: string }): string {
  return u.name;
}
export function bump(count: number): number {
  let next = count;
  // Increment the counter by one
  next += 1;
  return next;
}
