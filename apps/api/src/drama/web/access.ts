// VD-322.15 and .17: addresses that no shared page may hold come from the pass route: those of a UA16 drama once this browser has
// done the age step, and those of a holder. Runs in the browser.
import { kept } from "./dom";
import type { Address } from "./told";

/** Everything that the routes below answer and that is read here. */
interface Said {
  ticket: string;
  expires_at: string;
  age_confirmed: boolean;
  file: string;
  passes: { base: string; query: string }[];
  episodes: { number: number; pass: number; path: string }[];
}
const isSaid = (value: unknown): value is Said => value instanceof Object;
type Headers = Record<string, string>;
/** What the API says, or the status of its refusal. */
export async function call(path: string, body: object, headers: Headers): Promise<Said | number> {
  const answer = await fetch(`/api/v1/${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
  const said: unknown = answer.ok ? await answer.json() : null;
  return isSaid(said) ? said : answer.status;
}

const TICKET = "tribe.ticket";
interface Ticket {
  text: string;
  /** Milliseconds. */
  ends: number;
}
const isTicket = (value: unknown): value is Ticket =>
  value instanceof Object && "text" in value && "ends" in value;
function keptTicket(): Ticket | null {
  const value: unknown = JSON.parse(kept.read(TICKET) ?? "null");
  return isTicket(value) ? value : null;
}
const sent = (ticket: string): Headers => ({ "x-viewer-ticket": ticket });
/** A ticket with the age step in it: by the viewer's yes, or by an older ticket that has it. Null: the step has to be asked. */
async function renewed(body: object, headers: Headers): Promise<Headers | null> {
  const said = await call("viewer/ticket", body, headers);
  if (typeof said === "number" || !said.age_confirmed) return null;
  kept.write(TICKET, JSON.stringify({ text: said.ticket, ends: Date.parse(said.expires_at) }));
  return sent(said.ticket);
}
/** What this browser shows the API when it has done the age step before, else null. */
export async function grown(): Promise<Headers | null> {
  const old = keptTicket();
  if (old === null) return null;
  return old.ends > Date.now() ? sent(old.text) : renewed({}, sent(old.text));
}
export const growUp = (): Promise<Headers | null> => renewed({ age_confirmed: true }, {});

/** The address of each episode that the caller may play, by its number; or the status of the refusal. */
export async function passOf(
  drama: string,
  headers: Headers,
): Promise<Map<number, Address> | number> {
  const said = await call(`dramas/${drama}/pass?form=path`, {}, headers);
  if (typeof said === "number") return said;
  const { file, passes, episodes } = said;
  const addresses = episodes.map(({ number, pass, path }): [number, Address] => {
    const { base = "", query = "" } = passes[pass] ?? {};
    return [number, { base: base + path, query, file }];
  });
  return new Map(addresses);
}
