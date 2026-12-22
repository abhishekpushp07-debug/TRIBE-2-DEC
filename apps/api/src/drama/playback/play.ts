// What a phone needs to play one package. The edge checks `query` on every file under `base`, so the address of a locked
// episode is only ever made after the access check (plan 07, VD-301 to VD-304).
export interface Play {
  /** The folder of one package at the edge, ending in "/". */
  base: string;
  /** The playlist inside `base`. */
  file: "master.m3u8";
  /** Added to every request under `base`; empty when the supplier signs inside the path. */
  query: string;
  expires_at: string;
}

/** The shared answer for a free episode: the same text for everyone within one signing window. Null: no edge configured. */
export function freePlay(_drama: string, _package: string): Play | null {
  return null;
}
