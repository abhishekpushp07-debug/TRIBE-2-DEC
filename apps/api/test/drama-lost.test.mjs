// VD-303.07, VD-501 and VD-704 in a failover: the database's name does not resolve, or its server only reads. No phone's call ends
// the process, and every answer says when to come back.
import assert from "node:assert/strict";
import { test } from "node:test";
import { rootCertificates } from "node:tls";
import { beacon, send, ticket } from "../../../db/test/beacon-lab.ts";
import { dramaA, grant, pass, signed, sites, tokenEnv } from "../../../db/test/play-lab.ts";
import { admin, boot, links, newAccount, read, rowOf, wait } from "../../../db/test/drama-lab.ts";

const who = await newAccount();
await grant(who, dramaA.id);
const phone = await signed(who);

/** In a process that starts with this, the name of the database gives no address. */
const NAMELESS = `import dns from "node:dns";
const real = dns.lookup;
dns.lookup = (name, ...rest) =>
  name === "db.example.invalid"
    ? setImmediate(rest.at(-1), Object.assign(new Error("getaddrinfo EAI_AGAIN"), { code: "EAI_AGAIN" }))
    : real(name, ...rest);`;

/** A 503 that says when to come back, within half a minute. @param {Response} r */
const comeBack = async (r) => {
  const seconds = Number(r.headers.get("retry-after"));
  return [r.status, seconds >= 1 && seconds <= 30, (await read(r)).code];
};
const AWAY = [503, true, "PLAYBACK_UNAVAILABLE"];

test("the database's name does not resolve: records, passes and the list of removed episodes wait, and the process lives on", async () => {
  const lost = new URL(links.app_user);
  lost.hostname = "db.example.invalid";
  const api = await boot({
    ...sites.cloudfront.env,
    ...tokenEnv,
    DATABASE_URL: lost.href,
    CA_CERT: rootCertificates[0], // any authority: no connection is ever made
    NODE_OPTIONS: `--import=data:text/javascript,${encodeURIComponent(NAMELESS)}`,
  });
  // Nothing of this call goes to the database, so only the list of removed episodes is asked for: the first caller waits for it,
  // the second is answered and it is read behind him.
  const aside = () => send(ticket(), [beacon({ outcome: "won" })], { at: api });
  const first = await aside();
  await wait(3_300);
  const second = await aside();
  await wait(500);
  assert.equal(api.proc.exitCode, null, api.logs.slice(-3).join("\n").slice(0, 600));
  assert.deepEqual([first.status, second.status], [200, 200]);
  assert.deepEqual((await read(second)).stop, []);
  assert.deepEqual(await comeBack(await send(ticket(), [beacon()], { at: api })), AWAY);
  assert.deepEqual(await comeBack(await pass(api, dramaA.id, phone)), AWAY);
  assert.deepEqual(await comeBack(await pass(api, dramaA.id, who)), [503, true, "DB_UNAVAILABLE"]);
});

test("a server that only reads, as after a failover, is a database that is away", async (t) => {
  const { name } = await rowOf("select current_database() as name");
  const only = (/** @type {string} */ how) =>
    admin.query(`alter database ${String(name)} ${how} default_transaction_read_only`);
  await admin.query(`alter database ${String(name)} set default_transaction_read_only = on`);
  t.after(() => only("reset"));
  const api = await boot({ ...sites.cloudfront.env, ...tokenEnv });
  assert.deepEqual(await comeBack(await send(ticket(), [beacon()], { at: api })), AWAY);
  assert.deepEqual(await comeBack(await pass(api, dramaA.id, phone)), AWAY);
});
