// P003-A.P · REQ-1217. Each call builds exactly one constraint in two steps.
import assert from "node:assert/strict";
import { test } from "node:test";
import { addCheckNotValid, addForeignKeyNotValid } from "../sql-helpers.mjs";

const checkError = new Error(
  "addCheckNotValid: table and constraint must be snake_case identifiers",
);
const fkError = new Error(
  "addForeignKeyNotValid: snake_case identifiers and a `table(column)` reference only",
);

test("P CHECK only permits a schema prefix on the table", () => {
  for (const table of ["entries", "app.entries"]) {
    assert.doesNotThrow(() => {
      assert.deepEqual(addCheckNotValid(table, "qty_ok", "qty > 0"), [
        `alter table ${table} add constraint qty_ok check (qty > 0) not valid;`,
        `alter table ${table} validate constraint qty_ok;`,
      ]);
    });
  }
  assert.throws(() => addCheckNotValid("entries", "app.qty_ok", "qty > 0"), checkError);
  assert.throws(() => addCheckNotValid("x.app.entries", "qty_ok", "qty > 0"), checkError);
  assert.throws(() => addCheckNotValid("entries", ["qty_ok"], "qty > 0"), checkError);
});

test("P foreign keys keep schema prefixes on tables only", () => {
  for (const { table, ref } of [
    { table: "entries", ref: "owners(id)" },
    { table: "_p.entries", ref: "app.owners (id)" },
  ]) {
    assert.doesNotThrow(() => {
      assert.deepEqual(addForeignKeyNotValid(table, "owner_fk", "owner_id", ref), [
        `alter table ${table} add constraint owner_fk foreign key (owner_id) references ${ref} not valid;`,
        `alter table ${table} validate constraint owner_fk;`,
      ]);
    });
  }
  assert.throws(
    () => addForeignKeyNotValid("entries", "app.owner_fk", "oid", "owners(id)"),
    fkError,
  );
  assert.throws(() => addForeignKeyNotValid("entries", "fk", "entries.oid", "owners(id)"), fkError);
  assert.throws(() => addForeignKeyNotValid("app.a.entries", "fk", "oid", "owners(id)"), fkError);
});

test("P one local column requires one referenced column", () => {
  for (const ref of [
    "owners(id, org)",
    "app.owners(id,org)",
    "owners()",
    "owners(owners.id)",
    "x.app.owners(id)",
    ["owners(id)"],
  ]) {
    assert.throws(() => addForeignKeyNotValid("entries", "fk", "oid", ref), fkError);
  }
});
