export async function load(text: string): Promise<unknown> {
  await Promise.resolve();
  return JSON.parse(text);
}
