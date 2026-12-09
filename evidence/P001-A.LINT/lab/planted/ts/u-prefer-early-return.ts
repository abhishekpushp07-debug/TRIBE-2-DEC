export function save(user: { name: string } | null): void {
  if (user) {
    console.log(user.name);
    console.log("saved");
  }
}
