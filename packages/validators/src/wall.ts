// VD-112.07 (plan 07): the one sentence about which episodes are free and which are locked. The server sends it with every
// answer that shows a drama, so a page, a card and a link never say different things, on any phone.
interface Words {
  readonly en: string;
  readonly hi: string;
}
export interface Wall {
  /** Episodes 1 to this one are free. */
  readonly free: number;
  /** How many episodes there are. The same number as `free`: nothing is locked. */
  readonly of: number;
  readonly words: Words;
}
/** `given`: how many its creator gives. */
export function wallOf(given: number, of: number): Wall {
  if (of <= given) return { free: of, of, words: { en: "All free", hi: "सभी एपिसोड मुफ़्त" } };
  const next = given + 1;
  const [en, hi] =
    next === of ? [`episode ${of}`, `एपिसोड ${of}`] : [`${next} to ${of}`, `${next} से ${of}`];
  const words = {
    en: `First ${given} of ${of} free, ${en} locked`,
    hi: `${of} में से पहले ${given} मुफ़्त, ${hi} लॉक`,
  };
  return { free: given, of, words };
}

export interface Away {
  readonly number: number;
  readonly words: Words;
}
/** A number whose episode was out and is gone. Neither its title nor the reason is told. */
export const awayOf = (number: number): Away => ({
  number,
  words: { en: `Episode ${number} is not available`, hi: `एपिसोड ${number} उपलब्ध नहीं है` },
});
