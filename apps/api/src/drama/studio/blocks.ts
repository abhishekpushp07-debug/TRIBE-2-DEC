// VD-619.03: which block an episode lies in follows from its number alone, so a new episode never moves another one.
export interface Block {
  from: number;
  to: number;
  episodes: number;
}
interface Terms {
  from_episode: number;
  block_size: number | null;
}
/** The blocks of a plan over the episodes a drama has now, given by number and in order. Without a size they are one block. */
export function blocksOf(numbers: readonly number[], { from_episode, block_size }: Terms): Block[] {
  const blocks = new Map<number, Block>();
  for (const number of numbers.filter((n) => n >= from_episode)) {
    const from =
      block_size === null ? from_episode : number - ((number - from_episode) % block_size);
    blocks.set(from, { from, to: number, episodes: (blocks.get(from)?.episodes ?? 0) + 1 });
  }
  return [...blocks.values()];
}
