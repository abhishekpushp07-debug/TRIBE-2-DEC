type Opts = { readonly retries: number; readonly label: string };
export function run({ retries = 3, label = "x" }: Opts): string {
  return `${label}:${String(retries)}`;
}
