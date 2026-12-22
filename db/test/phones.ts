// Phones and accounts below the API, for the sign-in tests. Every step goes through the functions the API itself calls.
import assert from "node:assert/strict";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import pg from "pg";
import { cloneDb, ensureTemplate } from "../testdb.mjs";

/** The columns these functions answer with. */
export interface Row {
  challenge_id: string | null;
  limited_s: number | null;
  closed: string | null;
  outcome: string;
  account_id: string;
  session_id: string | null;
  pin_hash: string | null;
  tries_left: number;
  wait_s: number;
  new_phone: boolean | null;
  alarm: boolean | null;
  expires_at: Date;
}
/** A phone in the hand: bound to the number, or with a `challenge` one that has just entered its code. */
export interface Held {
  phone: Buffer;
  device: Buffer;
  challenge?: string | null;
}
interface Ask {
  phone?: Buffer;
  device?: Buffer;
  code?: Buffer;
  purpose?: string;
  daily?: number;
  message?: string | null;
}
export const hash = (): Buffer => createHash("sha256").update(randomBytes(16)).digest();
export const PIN = "$argon2id$synthetic";
const SEALED = "sealed number of a phone";

type Cells = Record<string, string | number | boolean | Date | null>;
type One = (sql: string, values: unknown[]) => Promise<Row>;
type Owner = (sql: string, values?: unknown[]) => Promise<Cells[]>;
interface Database {
  name: string;
  user: pg.Pool;
  owner: Owner;
  rows: (sql: string, values: unknown[]) => Promise<Row[]>;
  one: One;
  close: () => Promise<void>;
}
type Kit = Database &
  ReturnType<typeof steps> &
  ReturnType<typeof pins> &
  ReturnType<typeof people>;

/** One database, as the API's role sees it and as its owner does. */
export async function phones(tag: string): Promise<Kit> {
  await ensureTemplate();
  const db = await cloneDb(tag);
  const user = new pg.Pool({ connectionString: db.urls.app_user, max: 10 });
  const migrator = new pg.Pool({ connectionString: db.urls.migrator, max: 1 });
  async function owner(sql: string, values: unknown[] = []): Promise<Cells[]> {
    await migrator.query("begin");
    await migrator.query("select set_config('try.auth_op','sign_in',true)");
    const found = await migrator.query<Cells>(sql, values);
    await migrator.query("commit");
    return found.rows;
  }
  const rows = async (sql: string, values: unknown[]): Promise<Row[]> =>
    (await user.query<Row>(sql, values)).rows;
  async function one(sql: string, values: unknown[]): Promise<Row> {
    const [row] = await rows(sql, values);
    assert.ok(row);
    return row;
  }
  async function close(): Promise<void> {
    await Promise.all([user.end(), migrator.end()]);
    await db.drop();
  }
  const made = { name: db.name, user, owner, rows, one, close };
  return { ...made, ...steps(one), ...pins(one), ...people(owner) };
}

function steps(one: One) {
  const start = ({ phone = hash(), device = hash(), code = hash(), ...more }: Ask = {}) =>
    one("select * from app.code_start($1,1,array[$2::bytea],$3,$4,$5,$6,$7,$8)", [
      randomUUID(),
      phone,
      SEALED,
      device,
      code,
      more.purpose ?? "sign_in",
      more.message === undefined ? "sealed" : more.message,
      more.daily ?? 1_000_000,
    ]);
  const verify = (id: string | null, device: Buffer, [code, address = "home"]: [Buffer, string?]) =>
    one("select * from app.code_verify($1,$2,array[$3::bytea],$4)", [id, device, code, address]);
  /** A verified code on a phone. */
  async function proof(phone: Buffer, purpose = "sign_in", device = hash()) {
    const code = hash();
    const { challenge_id: id } = await start({ phone, device, code, purpose });
    await verify(id, device, [code]);
    return { id, device };
  }
  /** An account on a phone it is bound to. */
  async function account() {
    const phone = hash();
    const { id, device } = await proof(phone);
    const token = hash();
    const sql = "select * from app.sign_up($1,$2,$3,'2026-12',$4,false,'Test phone')";
    const made = await one(sql, [id, device, PIN, token]);
    assert.equal(made.outcome, "created");
    return { phone, device, token, id: made.account_id, session: made.session_id };
  }
  return { start, verify, proof, account };
}

function pins(one: One) {
  const attempt = ({ phone, device, challenge = null }: Held, address = "home") =>
    one("select * from app.pin_try($1,$2,$3,null,$4)", [
      challenge,
      challenge === null ? [phone] : null,
      device,
      address,
    ]);
  /** A try whose PIN is wrong, up to what the API does then. `alarm`: it closed the address to new phones. */
  async function miss(mine: Held, address = "home"): Promise<Row> {
    const given = await attempt(mine, address);
    if (given.pin_hash === null || given.new_phone !== true) return given;
    const sql = "select app.pin_missed($1,$2) as alarm";
    return { ...given, ...(await one(sql, [given.account_id, address])) };
  }
  /** The sign-in after a PIN that matched `compared`. `again` is the hash made of it with a newer secret. */
  const enter = (
    { phone, device, challenge = null }: Held,
    address = "home",
    [compared, again]: string[] = [PIN],
  ) =>
    one("select * from app.pin_passed($1,$2,$3,$4,$5,$6,false,null,$7,$8,$9,$10)", [
      challenge,
      challenge === null ? [phone] : null,
      device,
      address,
      compared,
      hash(),
      ...newer(phone, again),
    ]);
  return { attempt, miss, enter };
}
const newer = (phone: Buffer, pin?: string) =>
  pin === undefined ? [null, null, null, null] : [2, phone, SEALED, pin];

function people(owner: Owner) {
  /** Accounts that are already bound to one phone each, without their sign-ups. */
  async function crowd(size: number): Promise<Held[]> {
    const given = Array.from({ length: size }, () => ({ phone: hash(), device: hash() }));
    await owner(
      `with given as (select * from unnest($1::bytea[], $2::bytea[]) as g(phone, device)),
         made as (insert into app.accounts (phone_key, phone_hash, phone_sealed, pin_hash, age_declared_at, terms_version)
           select 1, g.phone, '${SEALED}', $3, now(), '2026-12' from given g returning id, phone_hash),
         epochs as (insert into app.session_epochs (actor_id, epoch) select id, 1 from made)
       insert into app.bound_phones (account_id, device_hash)
         select m.id, g.device from made m join given g on g.phone = m.phone_hash`,
      [given.map((one) => one.phone), given.map((one) => one.device), PIN],
    );
    return given;
  }
  /** One minute between two codes of a number. */
  const minute = () =>
    owner("update app.otp_challenges set created_at = created_at - interval '61 seconds'");
  return { crowd, minute };
}
