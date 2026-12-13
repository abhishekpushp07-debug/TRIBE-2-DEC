export async function statuses(urls: readonly string[]): Promise<number> {
  let n = 0;
  for (const u of urls) {
    const r = await fetch(u);
    n += r.status;
  }
  return n;
}
