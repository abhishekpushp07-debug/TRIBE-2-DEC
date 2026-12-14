const gone = (e: unknown): boolean => e instanceof Error && "code" in e && e.code === "ENOENT";
const handle = (e: unknown): string => (e instanceof Error ? e.message : "unknown failure");
export const readOrNull = (p: Promise<string>): Promise<string | null> =>
  p.catch((e: unknown) => {
    if (gone(e)) return null;
    throw e;
  });
export const none = (p: Promise<string>): Promise<string[]> => p.then(() => []);
export const handled = (p: Promise<string>): Promise<string> => p.catch((e: unknown) => handle(e));
