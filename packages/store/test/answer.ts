// What the strict store reads from a request and how it writes an answer.
import type { IncomingHttpHeaders } from "node:http";

export interface Call {
  method: string;
  key: string;
  query: URLSearchParams;
  headers: IncomingHttpHeaders;
  body: Buffer;
}
export interface Answer {
  status: number;
  headers?: Record<string, string>;
  body?: Buffer[];
}
export const tag = (name: string, value: string | number): string => `<${name}>${value}</${name}>`;
export function xml(name: string, inner: string, status = 200): Answer {
  const text = `<?xml version="1.0" encoding="UTF-8"?>${tag(name, inner)}`;
  return { status, headers: { "content-type": "application/xml" }, body: [Buffer.from(text)] };
}
export const refuse = (status: number, code: string): Answer =>
  xml("Error", tag("Code", code) + tag("Message", code), status);
