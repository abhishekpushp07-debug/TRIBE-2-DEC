// The little of the browser that this page uses, with types of our own: the lint reads the whole repository as one program, and the
// browser's types would change there what Node's mean.
export interface Elem {
  textContent: string;
  value: string;
  hidden: boolean;
  readonly dataset: Record<string, string | undefined>;
  append: (...inside: Inside[]) => void;
  replaceChildren: (...inside: Inside[]) => void;
  getAttribute: (name: string) => string | null;
  setAttribute: (name: string, value: string) => void;
  addEventListener: (type: string, act: (event: { preventDefault: () => void }) => void) => void;
  querySelector: (selector: string) => Elem | null;
  querySelectorAll: (selector: string) => Iterable<Elem>;
  scrollIntoView: () => void;
  focus: () => void;
}
export type Inside = Elem | string;
interface Page extends Pick<Elem, "addEventListener" | "querySelector"> {
  readonly body: Elem;
  readonly documentElement: Elem;
  readonly visibilityState: string;
  createElement: (name: string) => Elem;
  createElementNS: (space: string, name: string) => Elem;
  title: string;
}
declare const document: Page;
export const page = document;

/** One element, its attributes and what stands in it. A name like `svg:path` is one of a drawing. */
export function el(
  name: string,
  attributes: Record<string, string> = {},
  ...inside: Inside[]
): Elem {
  const made = name.startsWith("svg:")
    ? document.createElementNS("http://www.w3.org/2000/svg", name.slice(4))
    : document.createElement(name);
  for (const [key, value] of Object.entries(attributes)) made.setAttribute(key, value);
  made.append(...inside);
  return made;
}
/** `key` finds the button again after a part was drawn anew. */
export function button(key: string, act: () => void, ...inside: Inside[]): Elem {
  const made = el("button", { type: "button", "data-key": key }, ...inside);
  made.addEventListener("click", act);
  return made;
}
/** Writes only what has changed, so a screen reader says a thing once. */
export function write(node: Elem, text: string): void {
  if (node.textContent !== text) node.textContent = text;
}

const drawn = new WeakMap<Elem, string>();
/** Draws a part anew when what it says has changed, never under a finger for nothing. What was open stays open. The focus stays on
 * its button, or goes to the place where one stands now. */
export function redraw(node: Elem, said: unknown, make: () => Inside[]): void {
  const text = JSON.stringify(said);
  if (drawn.get(node) === text) return;
  drawn.set(node, text);
  const open = keysOf(node, "details[open]");
  const [held] = keysOf(node, ":focus");
  node.replaceChildren(...make());
  for (const key of open) find(node, key)?.setAttribute("open", "");
  if (held !== undefined) (find(node, held) ?? node.querySelector("[aria-current]"))?.focus();
}
const keysOf = (node: Elem, selector: string): string[] =>
  [...node.querySelectorAll(selector)].map((one) => one.dataset.key ?? "");
const find = (node: Elem, key: string): Elem | null =>
  node.querySelector(`[data-key="${key.replaceAll(/["\\]/g, "\\$&")}"]`);
