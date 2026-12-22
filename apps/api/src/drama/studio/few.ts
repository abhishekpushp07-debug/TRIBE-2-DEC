// VD-612, VD-613: a group of one to nine people is never shown, and no other number on these pages tells how many they were.
export const FEW = 10;
export const few = (people: number): boolean => people > 0 && people < FEW;

/** A number of people, or null when they are fewer than ten. */
export const shown = (people: number): number | null => (people < FEW ? null : people);
export const sum = (numbers: readonly number[]): number => numbers.reduce((a, b) => a + b, 0);
/**
 * What a sum has to leave out when its parts stand somewhere by themselves: the small ones, when they are fewer than ten people
 * together. More of them hide each other.
 */
export const untold = (parts: readonly number[]): number => {
  const small = sum(parts.filter(few));
  return few(small) ? small : 0;
};
