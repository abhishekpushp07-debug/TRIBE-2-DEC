interface Parts {
  readonly a: string;
  readonly b: string;
  readonly c: string;
  readonly d: string;
}
export function make(p: Parts): string {
  return p.a + p.b + p.c + p.d;
}
