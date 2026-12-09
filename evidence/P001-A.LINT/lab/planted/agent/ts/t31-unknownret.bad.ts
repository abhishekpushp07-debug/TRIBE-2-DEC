export function parse(text: string): unknown {
  return JSON.parse(text);
}
export async function fetchIt(url: string): Promise<unknown> {
  const r = await fetch(url);
  return r.json();
}
export function bag(): Record<string, unknown> {
  return {};
}
