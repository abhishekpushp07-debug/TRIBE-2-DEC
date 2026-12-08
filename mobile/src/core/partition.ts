// P006 J/K (REQ-1509, REQ-1507): one store per kind (cache, drafts, upload queue, signed links), partitioned by
// (account, generation) and persisted under a versioned key. Fields listed as private are kept in memory only.
// The storage port the account layer persists through (AsyncStorage on the phone; a Map in tests), and the tag.
export type KV = { getItem(k: string): Promise<string | null>; setItem(k: string, v: string): Promise<void>; removeItem(k: string): Promise<void>; keys(): Promise<string[]> };
export type Tag = { readonly account: string; readonly generation: number };
export type Partition<T> = {
  name: string;
  get(tag: Tag, key: string): T | undefined;
  set(tag: Tag, key: string, value: T, session?: { isCurrent(t: Tag): boolean }): Promise<boolean>;
  load(tag: Tag): Promise<void>;
  clearAccount(account: string): Promise<void>;
};
export function createPartition<T extends object>(name: string, kv: KV, version: number, o: { privateFields?: string[] } = {}): Partition<T> {
  const mem = new Map<string, Map<string, T>>(); const id = (t: Tag) => `${t.account}#${t.generation}`;
  const prefix = `tribe:${name}:v${version}:`; const keyOf = (t: Tag) => `${prefix}${t.account}:${t.generation}`;
  const strip = (v: T) => Object.fromEntries(Object.entries(v).filter(([k]) => !(o.privateFields ?? []).includes(k)));
  const persist = (t: Tag) => kv.setItem(keyOf(t), JSON.stringify({ v: version, items: Object.fromEntries([...(mem.get(id(t)) ?? new Map())].map(([k, v]) => [k, strip(v)])) }));
  return {
    name,
    get: (t, k) => mem.get(id(t))?.get(k),
    async set(t, k, v, session) {
      if (session && !session.isCurrent(t)) return false;  // a late write for an old (account, generation) is refused
      const m = mem.get(id(t)) ?? new Map<string, T>(); m.set(k, v); mem.set(id(t), m); await persist(t);
      if (session && !session.isCurrent(t)) { mem.delete(id(t)); await kv.removeItem(keyOf(t)); return false; }  // switched meanwhile
      return true;
    },
    async load(t) {
      const raw = await kv.getItem(keyOf(t)); if (!raw) return;
      try { const j = JSON.parse(raw) as { v: number; items: Record<string, T> }; if (j.v === version) mem.set(id(t), new Map(Object.entries(j.items))); } catch { await kv.removeItem(keyOf(t)); }
    },
    async clearAccount(account) {
      for (const k of [...mem.keys()]) if (k.startsWith(`${account}#`)) mem.delete(k);
      for (const k of await kv.keys()) if (k.startsWith(`tribe:${name}:`) && k.split(":")[3] === account) await kv.removeItem(k);
    },
  };
}
