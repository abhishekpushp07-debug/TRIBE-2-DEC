// VD-304.03: the supplier's own block list, which our check (apps/edge/check.ts) reads at the edge: CloudFront's key value store.
// Calls as documented in December 2026: 50 names at most, all of them or none, and only for whoever names the list's last state.
import { type Config, systemClock } from "@tribe/policy";
import { type KeyLogin, signingKey, signV4A } from "./sign";

/** One call names at most so many lines. */
export const NAMES_A_CALL = 50;
const CALL_MS = 5_000;

export type Change = "Puts" | "Deletes";
export interface HeldList {
  /** False when somebody else changed the list in the same moment: nothing was done, look again. */
  change: (kind: Change, names: readonly string[], signal?: AbortSignal) => Promise<boolean>;
  /** Asks the edge itself whether our check can read the list there. */
  readable: () => Promise<boolean>;
}
type ListConfig = Pick<
  Config,
  | "EDGE_SUPPLIER"
  | "EDGE_BASE_URL"
  | "EDGE_LIST_TARGET"
  | "EDGE_LIST_URL"
  | "EDGE_PURGE_KEY_ID"
  | "EDGE_PURGE_SECRET"
>;

class KeyValueStore implements HeldList {
  readonly #url: string;
  readonly #login: KeyLogin;
  readonly #edge: string;
  constructor(url: string, login: KeyLogin, edge: string) {
    this.#url = url;
    this.#login = login;
    this.#edge = edge;
  }

  /** The list's own state when there is no body, a change of its names when there is one. */
  async #call(body = "", state = "", signal?: AbortSignal): Promise<Response> {
    const [method, url] = body === "" ? ["GET", this.#url] : ["POST", `${this.#url}/keys`];
    const signed = signV4A({ method, url, body }, this.#login, systemClock.now());
    const late = AbortSignal.timeout(CALL_MS);
    const answer = await fetch(url, {
      method,
      headers: { ...signed, ...(state !== "" && { "if-match": state }) },
      signal: signal ? AbortSignal.any([signal, late]) : late,
      ...(body !== "" && { body }),
    });
    await answer.text(); // read to its end, so that the next call finds the connection open
    return answer;
  }

  async change(kind: Change, names: readonly string[], signal?: AbortSignal): Promise<boolean> {
    const list = await this.#call("", "", signal);
    if (!list.ok) throw new Error(`the edge's list answered ${list.status}`);
    const lines = names.map((Key) => (kind === "Puts" ? { Key, Value: "1" } : { Key }));
    const state = list.headers.get("etag") ?? "";
    const { ok, status } = await this.#call(JSON.stringify({ [kind]: lines }), state, signal);
    if (status === 409) return false;
    if (kind === "Deletes" && status === 404) return this.#each(names, signal);
    if (!ok) throw new Error(`the edge's list answered ${status}`);
    return true;
  }

  /** A name that is gone already stops the others of its call: each goes alone then, and "not found" is as good as done. */
  async #each(names: readonly string[], signal?: AbortSignal): Promise<boolean> {
    if (names.length === 1) return true;
    for (const name of names) if (!(await this.change("Deletes", [name], signal))) return false;
    return true;
  }

  async readable(): Promise<boolean> {
    const late = AbortSignal.timeout(CALL_MS);
    const answer = await fetch(`${this.#edge}/edge/state`, { signal: late });
    await answer.text();
    return answer.ok;
  }
}

/** Null where the supplier has no such list: its check reads the file. A missing setting stops the worker by its name. */
export function openList(cfg: ListConfig): HeldList | null {
  if (cfg.EDGE_SUPPLIER !== "cloudfront") return null;
  const target = cfg.EDGE_LIST_TARGET;
  const [, account] = /^arn:aws:cloudfront::(\d{12}):key-value-store\/[\w-]+$/u.exec(target) ?? [];
  if (account === undefined) throw new Error("Invalid EDGE_LIST_TARGET");
  const host = cfg.EDGE_LIST_URL || `https://${account}.cloudfront-kvs.global.api.aws`;
  const id = cfg.EDGE_PURGE_KEY_ID;
  const login = {
    id,
    key: signingKey(id, cfg.EDGE_PURGE_SECRET),
    service: "cloudfront-keyvaluestore",
  };
  return new KeyValueStore(
    `${host}/key-value-stores/${encodeURIComponent(target)}`,
    login,
    cfg.EDGE_BASE_URL,
  );
}
