// VD-121.18: nothing is left of the e-mail and outside sign-in: no route, no table, no setting and no program.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { after, test } from "node:test";
import { REGISTRY } from "@tribe/policy";
import { cloneDb, ensureTemplate } from "../../../db/testdb.mjs";
import { readAnswer, stage } from "../dist/test/harness.js";

await ensureTemplate();
const { phone, owner, close, urls } = await stage(await cloneDb("oldway"), 1);
after(close);
const [url = ""] = urls;

test("every route of the old sign-in is a 404, signed in or not", async () => {
  const { accessToken } = (await phone().join("480913")).body;
  /** @type {[string, string][]} */
  const old = [
    ["POST", "/api/v1/auth/callback"],
    ["GET", "/api/v1/recovery-requests/" + randomUUID()],
  ];
  for (const [method, path] of old) {
    for (const authorization of ["", "Bearer " + accessToken]) {
      const reply = await fetch(url + path, { method, headers: { authorization } });
      const { status, body } = await readAnswer(reply);
      assert.deepEqual([status, body.code], [404, "NOT_FOUND"], path);
    }
  }
});

test("no table, column, function or setting of it is left", async () => {
  const left = await owner(`
    select table_name as name from information_schema.columns where table_schema = 'app'
      and (table_name in ('auth_transactions', 'eligibility_verdicts') or column_name in ('issuer', 'email')
        or table_name = 'accounts' and column_name = 'subject')
    union all select proname from pg_proc where pronamespace = 'app'::regnamespace
      and proname in ('auth_tx_open', 'auth_tx_consume', 'email_seen_elsewhere')`);
  assert.deepEqual(left, []);
  const settings = Object.keys(REGISTRY).filter((key) => /ISSUER|MAIL|^AUTH_(?!PEPPER)/u.test(key));
  // The grievance officer's address, which the law wants shown: nobody signs in with it.
  assert.deepEqual(settings, ["GRIEVANCE_EMAIL"]);
});

test("its program is gone, and nothing that builds or lists the tests names it", () => {
  const root = join(import.meta.dirname, "../../..");
  assert.equal(existsSync(join(root, "apps/issuer/package.json")), false);
  const lists = ["package.json", "package-lock.json", "lint.mk", "Makefile", ".do/app.yaml"];
  for (const file of [...lists, ".github/workflows/check.yml", "scripts/test/test-names.json"]) {
    assert.doesNotMatch(readFileSync(join(root, file), "utf8"), /issuer/iu, file);
  }
});
