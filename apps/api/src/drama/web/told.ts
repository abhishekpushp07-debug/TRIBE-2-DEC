// What the server's page tells its script: the free episodes with their addresses, the others by name only.
export interface Address {
  /** The folder of the package at the edge, and what goes behind the "?" of every file in it. */
  base: string;
  query: string;
  /** The main playlist in that folder. */
  file: string;
}
export interface Episode {
  number: number;
  title: string;
  /** Of its own share link. */
  code: string;
  /** Only for a free episode, and never for a drama with an age step. */
  play: Address | null;
}
export interface Told {
  drama: string;
  /** The episode the link names, or the first. */
  at: number;
  /** Episodes 1 to this one are free. */
  free: number;
  age: boolean;
  episodes: Episode[];
  /** The app's name in the phone's store. */
  app: string;
}
export const isTold = (value: unknown): value is Told =>
  value instanceof Object && "drama" in value && "episodes" in value;
