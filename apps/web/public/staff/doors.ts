// The two places that can answer this page: our API, and the watcher that runs at another supplier and keeps the last picture.
import {
  type Answer,
  call,
  clientOf,
  createClient,
} from "../../../../packages/contracts/src/client.gen.ts";
import type { Outside } from "../../../../scripts/drama/outside-page.ts";
import { page } from "./dom.ts";

const LONGEST_MS = 8000;
export const inTime = (): { signal: AbortSignal } => ({ signal: AbortSignal.timeout(LONGEST_MS) });
/** A lost call is tried again at once: the page itself asks every ten seconds. */
const pause = () => new Promise<void>((done) => setTimeout(done, 200));

/** The token goes with the tab. The pass opens nothing but the last picture and stays for its 12 hours. */
export const kept = {
  token: (): string => sessionStorage.getItem("staff") ?? "",
  signIn: (token: string): void => {
    sessionStorage.setItem("staff", token);
  },
  pass: (pass: string): void => {
    localStorage.setItem("pass", pass);
  },
  signOut: (): void => {
    sessionStorage.removeItem("staff");
    localStorage.removeItem("pass");
  },
};
export const api = createClient("", {
  pause,
  session: {
    token: () => Promise.resolve(kept.token()),
    renew: () => Promise.resolve({ kind: "signed-out" }),
  },
});

const WATCHER = page.querySelector('meta[name="watcher"]')?.getAttribute("content") ?? "";
/** What the watcher sees, and to a good pass the last picture it was given. */
export async function askOutside(): Promise<Outside | null> {
  if (WATCHER === "") return null;
  const asked = {
    method: "POST",
    path: "/live",
    session: false,
    body: { pass: localStorage.getItem("pass") ?? "" },
  };
  const answer: Answer<Outside> = await call(clientOf(WATCHER, { pause }), asked, inTime());
  return answer.kind === "value" ? answer.value : null;
}
