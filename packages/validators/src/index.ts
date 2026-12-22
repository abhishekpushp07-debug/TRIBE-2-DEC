// @tribe/validators (P002 H, REQ-1107): one validator source for the API and the Expo app. Pure TypeScript + zod,
// no Node or DOM APIs, so Metro can bundle it. Issues carry field paths and codes, never the submitted values.
import { z } from "zod";

export const ProbeInput = z
  .object({
    handle: z
      .string()
      .min(3)
      .max(30)
      .regex(/^[a-z0-9_]+$/),
    age: z.number().int().min(18).max(120),
    email: z.email(),
  })
  .strict();
export type ProbeInput = z.infer<typeof ProbeInput>;

export type Issue = { path: string; code: string };
export type Result<T> = { ok: true; value: T } | { ok: false; issues: Issue[] };

export function validate<T>(schema: z.ZodType<T>, data: unknown): Result<T> {
  const r = schema.safeParse(data);
  if (r.success) return { ok: true, value: r.data };
  return {
    ok: false,
    issues: r.error.issues.map((i) => ({
      path: i.path.length ? i.path.join(".") : "(root)",
      code: i.code,
    })),
  };
}

export const VALIDATORS_MARKER = "tribe-validators-v1";
export * from "./latest";
export * from "./auth";
export * from "./uploads";
export * from "./drama";
export * from "./captions";
export * from "./caption-text";
export * from "./caption-language";
export * from "./wall";
export * from "./feed";
export * from "./feed-own";
export * from "./feed-shelves";
export * from "./player";
export * from "./social";
export * from "./search";
export * from "./safety";
export * from "./studio-numbers";
export * from "./compare";
export * from "./earnings";
export * from "./studio";
export * from "./watch";
