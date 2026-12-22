// The staff's way in: name, password and a code from the authenticator app (ruling 31).
import type { StaffLoginBody } from "../../../../packages/contracts/src/client.gen.ts";
import { el, type Elem, write } from "./dom.ts";
import type { Texts } from "./texts.ts";

/** `enter` answers with the sentence that says what was wrong, or with nothing. */
export function signInForm(t: Texts, enter: (who: StaffLoginBody) => Promise<string>): Elem {
  const field = (attributes: Record<string, string>) =>
    el("input", { required: "", autocapitalize: "none", spellcheck: "false", ...attributes });
  const name = field({ autocomplete: "username", maxlength: "80" });
  const password = field({ type: "password", autocomplete: "current-password" });
  const code = field({ autocomplete: "one-time-code", inputmode: "numeric", maxlength: "6" });
  const said = el("p", { role: "alert" });
  const form = el(
    "form",
    {},
    el("h2", {}, t.signIn),
    el("label", {}, t.name, name),
    el("label", {}, t.password, password),
    el("label", {}, t.code, code),
    el("button", {}, t.enter),
    said,
  );
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    void enter({ name: name.value, password: password.value, code: code.value }).then((wrong) => {
      code.value = "";
      write(said, wrong);
    });
  });
  return form;
}
