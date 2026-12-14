export function parse(text: string): unknown {
  return JSON.parse(text);
}
export const parseArrow = (text: string): any => JSON.parse(text);
