// VD-721: the operator's command makes two admins once; the invitations it prints open for their own two accounts only.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { after, test } from "node:test";
import { promisify } from "node:util";
import { lab } from "../../../db/test/safety-kit.ts";

const db = await lab("firstadmins");
after(() => db.close());
const run = promisify(execFile);

test("two admins with two invitations; the second run is refused", async () => {
  const [a, b, c] = [await db.person(), await db.person(), await db.person()];
  const args = [
    "apps/worker/dist/src/ops.js",
    "first-admins",
    a.id,
    "first.one",
    b.id,
    "first.two",
  ];
  const env = { ...process.env, DATABASE_URL: db.urls.app_worker };
  const { stdout } = await run(process.execPath, args, { env });
  const invites = Array.from(stdout.matchAll(/"([\w.]+)":"([\w-]{43})"/g), (m) => m.slice(1));
  assert.deepEqual(
    invites.map(([name]) => name),
    ["first.one", "first.two"],
  );
  await assert.rejects(run(process.execPath, args, { env }));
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
