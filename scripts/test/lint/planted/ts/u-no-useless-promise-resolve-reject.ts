export async function one(): Promise<number> {
  await Promise.resolve();
  return Promise.resolve(1);
}
