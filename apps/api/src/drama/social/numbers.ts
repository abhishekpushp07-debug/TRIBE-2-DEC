// VD-509.03: the one place in the API that reads a public number. Whatever shows one takes it from here: what the worker has
// folded from the rows (0030), with nothing added.
export type PublicNumber = "views" | "likes" | "saves" | "follows" | "shares" | "comments";

/** SQL for one number of a target, which is a column or a parameter. */
export const numberOf = (target: string, name: PublicNumber): string =>
  `coalesce((select t.n from app.target_counts t where t.target_id = ${target} and t.metric = '${name}'), 0)`;
