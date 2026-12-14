declare class BadRequestException extends Error {}
export function parse(raw: string): number {
  const n = Number(raw);
  if (Number.isNaN(n)) throw new BadRequestException("bad input");
  return n;
}
