// VD-714.01: a person whose name or face somebody copied, or a helper, reports it on the web page without an account.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { after, test } from "node:test";
import { served } from "./safety-api.ts";
import { rowsOf } from "./safety-kit.ts";
import { send } from "../../apps/web/public/send-report.js";

const { db, api, call, close } = await served("fakes");
after(close);

/** What a browser sends when the form of the page is filled in, to the API of this test. @param {Record<string, string>} given */
function fillIn(given) {
  const form = new FormData();
  for (const [name, value] of Object.entries(given)) form.set(name, value);
  return send(form, (path, init) => fetch(new URL(path, api.url), init), randomUUID());
}
/** A channel with a page, whose own person knows nothing of this. */
async function channel() {
  const d = await db.drama();
  const handle = `c${d.channel.replaceAll("-", "").slice(-12)}`;
  await db.admin("insert into app.handles (handle, channel_id) values ($1, $2)", [
    handle,
    d.channel,
  ]);
  return { ...d, handle };
}
const HELD = `select c.held, k.category from app.channels c
  join app.cases k on k.target_id = c.id where c.id = $1`;

test("VD-714.01 ten reports from the web page, signed out, in both languages: ten tickets due in two hours, the channel hidden first", async () => {
  for (let n = 0; n < 10; n++) {
    const { channel: id, handle } = await channel();
    const link =
      [`@${handle}`, `https://tribe.example/@${handle}`, handle.toUpperCase()][n % 3] ?? "";
    const hindi = n % 2 === 1;
    const words = hindi ? "यह मेरा चेहरा है" : "This is my face";
    const who = hindi ? "me" : "other";
    const before = Date.now();
    const ticket = await fillIn({ link, who, name: "marker Asha", words, contact: "" });
    assert.match(ticket.receipt, /^[A-Z0-9-]{8,20}$/);
    assert.match(ticket.code, /^\S{6,}$/);
    const due = Date.parse(ticket.dueAt) - before;
    assert.ok(due > 2 * 3_600_000 - 5000 && due < 2 * 3_600_000 + 5000, String(due));
    const state = await call("POST /public/reports/state", {
      receipt: ticket.receipt,
      code: ticket.code,
    });
    assert.equal(state.body.state, "received");
    const [row] = await db.admin(HELD, [id]);
    assert.deepEqual(
      [row?.held, row?.category],
      [true, "impersonation"],
      "hidden, and nobody was asked for a paper",
    );
  }
});

test("VD-714.01 the reviewer reads whom it concerns, a dump of the table does not, and the page asks for no document", async () => {
  const { channel: id, handle } = await channel();
  await fillIn({
    link: handle,
    who: "other",
    name: "marker Asha",
    words: "copied",
    contact: "marker-contact",
  });
  const dump = JSON.stringify(
    await db.admin("select r::text from app.reports r where target_id = $1", [id]),
  );
  assert.doesNotMatch(dump, /marker|Asha/u);
  const staff = await db.staff("reviewer");
  const [c] = await db.admin("select id from app.cases where target_id = $1", [id]);
  const [told] = rowsOf(
    (await call(`GET /staff/cases/${String(c?.id)}`, null, staff)).body.reports,
  );
  assert.deepEqual(
    [told?.about, told?.contact],
    [{ who: "other", name: "marker Asha" }, "marker-contact"],
  );
  const html = await readFile("apps/web/public/report.html", "utf8");
  assert.doesNotMatch(html, /type="file"|Aadhaar|आधार|passport/iu);
  const said = (/** @type {string} */ lang) => html.split(`<span lang="${lang}">`).length - 1;
  assert.ok(said("en") >= 8, "labels");
  assert.equal(said("en"), said("hi"), "every line in both languages");
  for (const bad of [
    { link: "", name: "A" },
    { link: "nobody_has_this", name: "A" },
    { link: handle, name: "" },
  ])
    await assert.rejects(fillIn({ who: "me", words: "", contact: "", ...bad }), /LINK|NAME/);
});
