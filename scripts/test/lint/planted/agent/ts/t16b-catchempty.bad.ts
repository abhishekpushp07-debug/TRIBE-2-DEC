import { readFileSync } from "node:fs";
export function readList(path: string): string[] {
  try {
    return readFileSync(path, "utf8").split("\n");
  } catch {
    return [];
  }
}
export function readText(path: string): string {
  try {
    return readFileSync(path, "utf8");
  } catch {
    return "";
  }
}
export function readObject(path: string): object {
  try {
    return { text: readFileSync(path, "utf8") };
  } catch {
    return {};
  }
}
export const later = (p: Promise<string>): Promise<string> => p.catch(() => "");
export const exists = (p: Promise<boolean>): Promise<boolean> => p.catch(() => false);
export const count = (p: Promise<number>): Promise<number> => p.catch(() => 0);
export const items = (p: Promise<string[]>): Promise<string[]> => p.catch(() => []);
export const fields = (p: Promise<object>): Promise<object> => p.catch(() => ({}));
export const maybe = (p: Promise<string | undefined>): Promise<string | undefined> => p.catch(() => undefined);
export const logged = (p: Promise<string[]>): Promise<string[]> =>
  p.catch((e: unknown) => {
    console.error(e);
    return [];
  });
export const rejected = (p: Promise<string>): Promise<string> => p.then(undefined, () => "");
export const named = (p: Promise<string>): Promise<string> =>
  p.catch(function (e: unknown) {
    console.error(e);
    return "";
  });
