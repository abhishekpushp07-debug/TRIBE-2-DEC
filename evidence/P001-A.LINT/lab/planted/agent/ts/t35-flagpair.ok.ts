export type Screen = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; data: readonly string[] };
export interface Retry {
  enabled: boolean;
  retries: number;
}
