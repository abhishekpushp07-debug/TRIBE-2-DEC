function takes(s: string): string {
  return s;
}
export function port(text: string): number {
  const data = JSON.parse(text);
  const p = data.server.port;
  data.log();
  return p;
}
export function pass(text: string): string {
  return takes(JSON.parse(text));
}
