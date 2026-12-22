// P003 P (REQ-1217, ED03 p031): add a constraint to a large table without a long lock.
// Step 1 (`… not valid`) takes a brief lock and checks only new and updated rows. Step 2 (`validate constraint`) scans the
// old rows under a SHARE UPDATE EXCLUSIVE lock, so reads and writes continue. Put the two steps in two migrations (or the
// validate in a later deploy) so a failing VALIDATE never blocks the first one. Fix violating rows before step 2.
const NAME = /^[a-z_][a-z0-9_]*$/;
const TABLE = /^[a-z_][a-z0-9_]*(\.[a-z_][a-z0-9_]*)?$/;
const REF = /^[a-z_][a-z0-9_]*(\.[a-z_][a-z0-9_]*)? ?\([a-z_][a-z0-9_]*\)$/;

/** @param {unknown} value @param {RegExp} pattern */
function matches(value, pattern) {
  return typeof value === "string" && pattern.test(value);
}

/**
 * @param {unknown} table
 * @param {unknown} name
 * @param {unknown} check
 * @returns {[string, string]} the two statements: add NOT VALID, then VALIDATE
 */
export function addCheckNotValid(table, name, check) {
  if (!matches(table, TABLE) || !matches(name, NAME)) {
    throw new Error("addCheckNotValid: table and constraint must be snake_case identifiers");
  }
  // Trusted migration-author SQL. Refuse statement breaks and comments.
  if (typeof check !== "string" || check.length === 0 || /;|--|\/\*/.test(check)) {
    throw new Error("addCheckNotValid: check must be a single expression");
  }
  return [
    `alter table ${table} add constraint ${name} check (${check}) not valid;`,
    `alter table ${table} validate constraint ${name};`,
  ];
}

/**
 * One local column and one referenced column. Only table names can include a schema.
 * @param {unknown} table
 * @param {unknown} name
 * @param {unknown} column
 * @param {unknown} ref
 * @returns {[string, string]}
 */
export function addForeignKeyNotValid(table, name, column, ref) {
  if (
    !matches(table, TABLE) ||
    !matches(name, NAME) ||
    !matches(column, NAME) ||
    !matches(ref, REF)
  ) {
    throw new Error(
      "addForeignKeyNotValid: snake_case identifiers and a `table(column)` reference only",
    );
  }
  return [
    `alter table ${table} add constraint ${name} foreign key (${column}) references ${ref} not valid;`,
    `alter table ${table} validate constraint ${name};`,
  ];
}
