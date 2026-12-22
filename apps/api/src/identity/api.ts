// VD-121: what a number, a code and a PIN become before they reach the database, and how many PINs are hashed at once.
import {
  argon2,
  createHash,
  createHmac,
  randomBytes,
  randomInt,
  timingSafeEqual,
} from "node:crypto";
import { deriveKey, pepperSecrets, seal, unsealAny } from "@tribe/policy";
import { COMMON_PINS } from "./common-pins.ts";

// Ruling 23, OWASP's Argon2id setting: 19 MiB and two passes. A process runs at most two at a time.
const COST = { memory: 19_456, passes: 2, parallelism: 1, tagLength: 32 };
const FORM = /^\$argon2id\$v=19\$m=19456,t=2,p=1,keyid=(\d+)\$([\w-]{22})\$([\w-]{43})$/u;
const AT_ONCE = 2;
const WAIT_MS = 1_000;

// The secret goes into the hash itself: without it a copy of the database gives no PIN however long somebody searches.
const hashPin = (secret: Buffer, pin: string, nonce: Buffer): Promise<Buffer> =>
  new Promise((resolve, reject) => {
    argon2("argon2id", { ...COST, message: pin, nonce, secret }, (error, out) => {
      if (error === null) resolve(out);
      else reject(error);
    });
  });

/** A phone's own secret is 32 random bytes, so a plain hash of it cannot be searched. */
export const deviceHash = (device: string): Buffer => createHash("sha256").update(device).digest();
export const newCode = (): string => String(randomInt(1_000_000)).padStart(6, "0");

const IST_MS = 330 * 60_000;
/** 18 years old today, on India's calendar. Both dates are "YYYY-MM-DD", so text order is time order. */
export function isAdult(birthDate: string, now: Date): boolean {
  const today = new Date(now.getTime() + IST_MS).toISOString().slice(0, 10);
  return birthDate <= String(Number(today.slice(0, 4)) - 18) + today.slice(4);
}

interface Own {
  readonly phone: string;
  readonly birthDate?: string;
}
function birthForms(birthDate = ""): readonly string[] {
  const [year = "", month = "", day = ""] = birthDate.split("-");
  const short = year.slice(2);
  return [
    day + month + short,
    month + day + short,
    short + month + day,
    year + month,
    month + year,
    day + year,
    year + day,
  ];
}
/** The PINs anybody tries first: own numbers and dates, the most used ones, one step repeated (222222, 890123), a block repeated (383838) and pairs (442299). */
export function pinRefusal(
  pin: string,
  own: Own,
): "common" | "own_number" | "birth_date" | undefined {
  if (pin.includes(own.phone.slice(-4)) || own.phone.includes(pin)) return "own_number";
  if (birthForms(own.birthDate).includes(pin)) return "birth_date";
  if (COMMON_PINS.includes(pin) || /^(?:(\d{1,3})\1+|(\d)\2(\d)\3(\d)\4)$/u.test(pin))
    return "common";
  const steps = Array.from(pin, (digit, i) => (10 + Number(digit) - Number(pin[i - 1])) % 10);
  return new Set(steps.slice(1)).size === 1 ? "common" : undefined;
}

interface Keys {
  readonly key: number;
  readonly secret: string;
  readonly phone: Buffer;
  readonly code: Buffer;
  readonly pin: Buffer;
  readonly address: Buffer;
  readonly session: Buffer;
}
const mac = (key: Buffer, text: string | Buffer): Buffer =>
  createHmac("sha256", key).update(text).digest();
const OWN_BYTES = 20; // of the 32 in a long login; the other 12 say who made it

/** Everything that needs AUTH_PEPPER. Today's secret makes; an older one still finds and opens what it made. */
export class Identity {
  readonly #setting: string;
  readonly #today: Keys;
  readonly #all: readonly Keys[];
  constructor(setting: string) {
    this.#setting = setting;
    this.#all = pepperSecrets(setting).map(({ key, secret }) => {
      const of = (purpose: string) => deriveKey(secret, purpose);
      return {
        key,
        secret,
        phone: of("phone"),
        code: of("code"),
        pin: of("pin"),
        address: of("address"),
        session: of("session"),
      };
    });
    const [today] = this.#all;
    if (today === undefined) throw new Error("Invalid AUTH_PEPPER");
    this.#today = today;
  }
  /** The number as the database holds it: today's hash first, then older ones that may still name an account. */
  number(phone: string): { key: number; hashes: Buffer[]; sealed: string } {
    const { key, secret } = this.#today;
    const hashes = this.#all.map((keys) => mac(keys.phone, phone));
    return { key, hashes, sealed: seal(secret, "phone", phone) };
  }
  phone(sealed: string): string {
    return unsealAny(this.#setting, "phone", sealed);
  }
  /**
   * Bound to its challenge, so one stored hash says nothing about another. Today's is first and is stored; the others match a
   * code that was asked for at a machine with another first secret.
   */
  codeHashes(challenge: string, code: string): Buffer[] {
    return this.#all.map((keys) => mac(keys.code, `${challenge}:${code}`));
  }
  /** A phone's long login. */
  newSession(): string {
    const own = randomBytes(OWN_BYTES);
    return Buffer.concat([own, mac(this.#today.session, own).subarray(OWN_BYTES)]).toString(
      "base64url",
    );
  }
  /** Did this server make it? A made-up one is refused without a question to the database. */
  madeSession(token: string): boolean {
    const bytes = Buffer.from(token, "base64url");
    // Written another way the same bytes are another token: the database knows only one of them.
    if (bytes.length !== 32 || bytes.toString("base64url") !== token) return false;
    const [own, rest] = [bytes.subarray(0, OWN_BYTES), bytes.subarray(OWN_BYTES)];
    return this.#all.some((keys) =>
      timingSafeEqual(mac(keys.session, own).subarray(OWN_BYTES), rest),
    );
  }
  /** An address is only ever counted, so the database gets its keyed hash. */
  address(ip: string): string {
    return mac(this.#today.address, ip).toString("base64url");
  }
  /** The number leaves the request here and beside its hash, both times sealed: this one is for the worker that sends the SMS. */
  message(phone: string, code: string): string {
    return seal(this.#today.secret, "sms", JSON.stringify({ to: phone, code }));
  }
  async newPin(pin: string): Promise<string> {
    const salt = randomBytes(16);
    const hash = await hashPin(this.#today.pin, pin, salt);
    const cost = `v=19$m=19456,t=2,p=1,keyid=${String(this.#today.key)}`;
    return ["", "argon2id", cost, salt.toString("base64url"), hash.toString("base64url")].join("$");
  }
  async pinMatches(pin: string, stored: string): Promise<boolean> {
    const [, key, salt = "", hash = ""] = FORM.exec(stored) ?? [];
    const keys = this.#all.find((one) => one.key === Number(key));
    if (keys === undefined) return false;
    const want = Buffer.from(hash, "base64url");
    const got = await hashPin(keys.pin, pin, Buffer.from(salt, "base64url"));
    return got.length === want.length && timingSafeEqual(got, want);
  }
  /** Made with today's secret. Anything else is made again at the next right PIN. */
  isToday(stored: string): boolean {
    return FORM.exec(stored)?.[1] === String(this.#today.key);
  }
}

/** At most two hashes at once, or `atOnce` of other work. The rest wait a second in order; then `run` answers undefined and nothing was done. */
export class HashSlots {
  #busy = 0;
  readonly #waiting = new Set<(free: boolean) => void>();
  readonly #atOnce: number;
  constructor(atOnce = AT_ONCE) {
    this.#atOnce = atOnce;
  }

  async run<T>(work: () => Promise<T>): Promise<T | undefined> {
    if (!(await this.#take())) return undefined;
    try {
      return await work();
    } finally {
      const [next] = this.#waiting;
      if (next === undefined) this.#busy -= 1;
      else next(true);
    }
  }

  #take(): Promise<boolean> {
    if (this.#busy < this.#atOnce) {
      this.#busy += 1;
      return Promise.resolve(true);
    }
    return new Promise((resolve) => {
      const settle = (free: boolean) => {
        clearTimeout(timer);
        this.#waiting.delete(settle);
        resolve(free);
      };
      const timer = setTimeout(settle, WAIT_MS, false);
      this.#waiting.add(settle);
    });
  }
}

const PHONE = /^\+91[6-9]\d{9}$/u;
interface Settings {
  AUTH_PEPPER: string;
  SMS_PROVIDER: string;
  REVIEW_PHONE: string;
  REVIEW_CODE: string;
}
/** The store reviewer's login is a number with a fixed code. Half of one is a boot error. */
function checkReview({ REVIEW_PHONE, REVIEW_CODE }: Settings): void {
  if (REVIEW_PHONE === "" && REVIEW_CODE === "") return;
  if (!PHONE.test(REVIEW_PHONE)) throw new Error("Invalid REVIEW_PHONE");
  if (!/^\d{6}$/u.test(REVIEW_CODE)) throw new Error("Invalid REVIEW_CODE");
}
/**
 * The sign-in settings, or a boot error that names the key. "test" sends nothing, so a public listener never runs with it, and
 * no setting makes an exception (ruling 60). The reviewer's login stands beside the real sender.
 */
export function signInSettings(cfg: Settings, loopback: boolean): void {
  if (cfg.AUTH_PEPPER !== "" || !loopback) pepperSecrets(cfg.AUTH_PEPPER);
  checkReview(cfg);
  const senders = loopback ? ["", "test", "http"] : ["http"];
  if (!senders.includes(cfg.SMS_PROVIDER)) throw new Error("Invalid SMS_PROVIDER");
}
/** Which long logins are looked up. A loopback listener takes any: only this machine reaches it, and tests write their own. */
export function sessionCheck(cfg: Settings, loopback: boolean): (token: string) => boolean {
  if (loopback) return () => true;
  const keys = new Identity(cfg.AUTH_PEPPER);
  return (token) => keys.madeSession(token);
}
