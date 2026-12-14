interface Cursor {
  readonly skip: (n: number) => Cursor;
}
interface Tasks {
  readonly todo: (title: string) => Tasks;
}
export const PAGE = { skip: 10, take: 20 };
export const next = (c: Cursor): Cursor => c.skip(PAGE.skip);
export const plan = (t: Tasks): Tasks => t.todo("write the docs");
