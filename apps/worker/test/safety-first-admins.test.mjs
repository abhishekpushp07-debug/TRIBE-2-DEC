// VD-721: the operator's command makes two admins once; the invitations it prints open for their own two accounts only.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { after, test } from "node:test";
import { lab, ops } from "../../../db/test/safety-kit.ts";

const db = await lab("firstadmins");
after(() => db.close());

test("two admins with two invitations; the second run is refused", async () => {
  const [a, b, c] = [await db.person(), await db.person(), await db.person()];
  const make = () => ops(db, "first-admins", a.id, "first.one", b.id, "first.two");
  const stdout = await make();
  const invites = Array.from(stdout.matchAll(/"([\w.]+)":"([\w-]{43})"/g), (m) => m.slice(1));
  assert.deepEqual(
    invites.map(([name]) => name),
    ["first.one", "first.two"],
  );
  await assert.rejects(make());
  const use = "select app.staff_enrol($1, '$argon2id$x', '\\x00') as name";
  const hash = createHash("sha256")
    .update(invites[0]?.[1] ?? "")
    .digest();
  for (const p of [b, c]) await assert.rejects(db.as(p.id, use, [hash]), { code: "TS001" });
  assert.deepEqual(await db.as(a.id, use, [hash]), [{ name: "first.one" }]);
  const roles = await db.admin(
    "select role, ends_at < now() + interval '91 days' as short from app.staff_roles",
  );
  assert.deepEqual(roles, [
    { role: "admin", short: true },
    { role: "admin", short: true },
  ]);
});
