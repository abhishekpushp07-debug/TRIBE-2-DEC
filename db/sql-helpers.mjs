// P003 P (REQ-1217, ED03 p031): add a constraint to a large table without a long lock.
// Step 1 (`… not valid`) takes a brief lock and checks only new and updated rows. Step 2 (`validate constraint`) scans the
// old rows under a SHARE UPDATE EXCLUSIVE lock, so reads and writes continue. Put the two steps in two migrations (or the
// validate in a later deploy) so a failing VALIDATE never blocks the first one. Fix violating rows before step 2.
const IDENT = /^[a-z_][a-z0-9_]*(\.[a-z_][a-z0-9_]*)?$/;
const REF = /^[a-z_][a-z0-9_]*(\.[a-z_][a-z0-9_]*)? ?\([a-z_][a-z0-9_]*(, ?[a-z_][a-z0-9_]*)*\)$/;
// `check` is migration-author SQL (never user input); still, one expression only: no statement breaks or comments.
const oneExpression = (x) => typeof x === "string" && x.length > 0 && !/;|--|\/\*/.test(x);
/** @returns {[string, string]} the two statements: add NOT VALID, then VALIDATE */
export function addCheckNotValid(table, name, check) {
  if (!IDENT.test(table) || !IDENT.test(name)) throw new Error("addCheckNotValid: table and constraint must be snake_case identifiers");
  if (!oneExpression(check)) throw new Error("addCheckNotValid: check must be a single expression");
  return [`alter table ${table} add constraint ${name} check (${check}) not valid;`, `alter table ${table} validate constraint ${name};`];
}
/** The same for a foreign key: @returns {[string, string]} */
export function addForeignKeyNotValid(table, name, column, ref) {
  if (![table, name, column].every((x) => IDENT.test(x)) || !REF.test(ref)) throw new Error("addForeignKeyNotValid: snake_case identifiers and a `table(column)` reference only");
  return [`alter table ${table} add constraint ${name} foreign key (${column}) references ${ref} not valid;`, `alter table ${table} validate constraint ${name};`];
}
