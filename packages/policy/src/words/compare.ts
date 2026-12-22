// VD-223.13. A changed word list goes in only when it does no worse on the marked phrases than the one in use.
export interface Phrase {
  readonly text: string;
  readonly bad: boolean;
}
export interface Comparison {
  /** Bad phrases that only the list in use holds. */
  missed: string[];
  /** Clean phrases that only the new list holds. */
  held: string[];
  /** Fewer bad ones held in all, or more clean ones. */
  worse: boolean;
}
/** `before` and `after` are the texts that each list holds. */
export function compare(
  phrases: readonly Phrase[],
  before: ReadonlySet<string>,
  after: ReadonlySet<string>,
): Comparison {
  const only = (bad: boolean, one: ReadonlySet<string>, other: ReadonlySet<string>) =>
    phrases
      .filter((p) => p.bad === bad && one.has(p.text) && !other.has(p.text))
      .map((p) => p.text);
  const [missed, found] = [only(true, before, after), only(true, after, before)];
  const [held, freed] = [only(false, after, before), only(false, before, after)];
  return { missed, held, worse: missed.length > found.length || held.length > freed.length };
}
