export async function getValue(p: Promise<number>): Promise<number> {
  const v = await p;
  return v + 1;
}
