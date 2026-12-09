import type { Payment } from "../../api/src/payments.js";
export const ids = (ps: readonly Payment[]): string[] => ps.map((p) => p.id);
