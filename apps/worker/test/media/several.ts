/** Works on a list three at a time, so that a test of forty files ends soon and leaves the machine some room. */
export async function several<T>(
  list: readonly T[],
  work: (item: T, i: number) => Promise<unknown>,
): Promise<void> {
  const rest = list.entries();
  const hand = async () => {
    for (const [i, item] of rest) await work(item, i);
  };
  await Promise.all([hand(), hand(), hand()]);
}
