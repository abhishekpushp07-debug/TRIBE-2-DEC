// VD-414, VD-416 (plan 07): the key rule of 0043 followed in this process, step for step as app.search_sound follows it.
import { systemClock } from "@tribe/policy";
import type { Pool, PoolClient } from "pg";
import { db } from "../../db";

interface Step {
  step: number;
  how: "letters" | "text" | "pattern";
  beyond: boolean;
  find: string;
  put: string;
}
interface Rule {
  rule: number;
  steps: Step[];
  words: Record<string, string>;
}
export interface KeyRule {
  readonly number: number;
  /** What was typed, tidied, in its own script. */
  plain: (text: string) => string;
  /** The sounds of it in Roman letters. */
  sound: (text: string) => string;
  /** The key: words whose spelling does not say their sound are replaced. */
  mapped: (sound: string) => string;
}

type Change = (text: string) => string;
function change({ how, find, put }: Step): Change {
  if (how === "text") return (text) => text.replaceAll(find, () => put);
  if (how === "pattern") {
    const pattern = new RegExp(find, "gu");
    const by = put.replaceAll("\\1", "$1");
    return (text) => text.replace(pattern, by);
  }
  const to = Array.from(put);
  const letters = new Map<string, string>();
  for (const [i, letter] of Array.from(find).entries())
    if (!letters.has(letter)) letters.set(letter, to[i] ?? ""); // the first partner wins; one without goes
  return (text) => Array.from(text, (letter) => letters.get(letter) ?? letter).join("");
}

const PLAIN = 19; // the last step of the plain form
const lower = (text: string) => Array.from(text, (letter) => letter.toLowerCase()).join("");
function follow({ rule, steps, words }: Rule): KeyRule {
  const changes = steps.map((step) => ({ ...step, make: change(step) }));
  const known = new Map(Object.entries(words));
  const run = (text: string, last: number) => {
    const bare = lower(text.normalize("NFKD")).replaceAll(/[\u0300-\u036f]+/gu, "");
    let now = ` ${bare.normalize("NFC")} `;
    const beyond = /\P{ASCII}/u.test(now);
    for (const { step, make, beyond: only } of changes)
      if (step <= last && (beyond || !only)) now = make(now);
    return now.replaceAll(/ {2,}/gu, " ").replaceAll(/^ | $/gu, "");
  };
  return {
    number: rule,
    plain: (text) => run(text, PLAIN),
    sound: (text) => run(text, Infinity),
    mapped: (sound) =>
      sound
        .split(" ")
        .map((word) => known.get(word) ?? word)
        .join(" "),
  };
}

/** The rule in use and the one before it, whose rows may not all be rewritten yet. */
const RULES = `
  select rule, (select json_agg(k order by k.step) from app.key_steps k where k.rule = r.rule) as steps,
    (select coalesce(json_object_agg(w.word, w.put), '{}') from app.key_words w where w.rule = r.rule) as words
  from unnest(array[app.search_rule(), app.search_rule() - 1]) as r (rule)
  where exists (select from app.key_steps k where k.rule = r.rule) order by rule desc`;
export async function readRules(from: Pick<Pool | PoolClient, "query">): Promise<KeyRule[]> {
  const { rows } = await from.query<Rule>(RULES);
  return rows.map(follow);
}

/** A new rule is known everywhere this long after its migration; the worker waits longer before it rewrites a row. */
const KEEP_MS = 30_000;
class Kept {
  private rules: Promise<KeyRule[]> | undefined;
  private readAt = 0;

  /** Reads them again after a while. When that fails the old ones stay: the rule does not change while the database is away. */
  get(): Promise<KeyRule[]> {
    const now = systemClock.now().getTime();
    if (this.rules && now - this.readAt < KEEP_MS) return this.rules;
    const old = this.rules;
    this.readAt = now;
    this.rules = readRules(db()).catch((error: unknown) => {
      this.rules = old;
      if (old) return old;
      throw error;
    });
    return this.rules;
  }
}
const kept = new Kept();
export const keyRules = (): Promise<KeyRule[]> => kept.get();
