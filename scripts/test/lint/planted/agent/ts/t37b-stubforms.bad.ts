export function plain(): number {
  throw Error("not implemented");
}
export function template(): number {
  throw new Error(`not implemented`);
}
export function later(): number {
  throw new Error("Not yet implemented");
}
export function typed(): number {
  throw new TypeError("not implemented");
}
export function rust(): number {
  throw new Error("unimplemented");
}
class NotImplementedError extends Error {}
declare class NotImplementedException extends Error {}
declare class HttpException extends Error {
  constructor(message: string, status: number);
}
export function ranged(): number {
  throw new RangeError("not implemented");
}
export function local(): number {
  throw new NotImplementedError("not implemented");
}
export function nest(): number {
  throw new NotImplementedException();
}
export function bare(): number {
  throw new NotImplementedError();
}
export function http(): number {
  throw new HttpException("not implemented", 501);
}
