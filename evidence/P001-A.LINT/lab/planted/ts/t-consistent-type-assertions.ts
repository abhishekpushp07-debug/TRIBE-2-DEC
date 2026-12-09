export type Config = { port: number };
export function load(text: string): Config {
  return JSON.parse(text) as Config;
}
export const names = ["a", "b"] as const;
