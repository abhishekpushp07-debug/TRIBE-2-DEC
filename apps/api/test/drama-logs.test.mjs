// VD-301.06 with the plan's numbers: passes, refusals and crashes at both suppliers, and what of them is written down.
import assert from "node:assert/strict";
import { test } from "node:test";
import { dramaA, grant, pass, sites, stranger, viewer } from "../../../db/test/play-lab.ts";
import { admin, inLines, wait } from "../../../db/test/drama-lab.ts";

const SECRET = /Policy=|Signature=|bcdn_token|HS256-|[0-9a-f]{32}/u;

test("200 passes, 50 refusals and 20 crashes at both suppliers: no line of the log and no refusal holds an address, a token or a package", async () => {
  await grant(viewer, dramaA.id);
  for (const { api, env } of Object.values(sites)) {
    /** @type {Record<number, number>} */
    const seen = {};
    /** @type {string[]} */
    const refused = [];
    const asks = (/** @type {number} */ n, /** @type {any} */ who) =>
      inLines(Array(n).keys(), async () => {
        const r = await pass(api, dramaA.id, who);
        seen[r.status] = (seen[r.status] ?? 0) + 1;
        const text = await r.text();
        if (r.ok) assert.match(text, SECRET, "the search finds what is there");
        else refused.push(text);
      });
    await asks(200, viewer);
    await asks(50, stranger);
    await admin.query("alter table app.passes rename to passes_gone");
    await asks(20, viewer);
    await admin.query("alter table app.passes_gone rename to passes");
    await wait(300);
    assert.deepEqual(seen, { 200: 200, 403: 50, 500: 20 });
    assert.deepEqual(
      [...refused, ...api.logs].filter((line) => SECRET.test(line)),
      [],
    );
    const out = api.logs.join("\n");
    assert.match(out, /"status":500/u, "the crashes are in the log");
    for (const line of String(env.EDGE_SIGNING_KEY).split("\n"))
      if (line.length > 8) assert.ok(!out.includes(line));
  }
});
