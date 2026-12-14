import type { Payment } from "../../../packages/contracts/src/index.js";
export const ids = (ps: readonly Payment[]): string[] => ps.map((p) => p.id);
