/// <reference lib="dom" />
// VD-714.01: sends the form of report.html and shows its ticket, in English or Hindi.
import { send } from "./send-report.js";

const { document: page, navigator: phone } = globalThis;
/** @param {string} id */
function part(id) {
  const found = page.getElementById(id);
  if (found === null) throw new Error(id);
  return found;
}
/** Shows one line under the form, or none. @param {string} fault */
function say(fault) {
  for (const id of ["LINK", "NAME", "LATER"]) part(id).hidden = id !== fault;
}

const root = page.documentElement;
root.lang = phone.language.startsWith("hi") ? "hi" : "en";
part("language").addEventListener("click", () => {
  root.lang = root.lang === "hi" ? "en" : "hi";
});

const key = crypto.randomUUID();
const form = page.querySelector("form");
/** @param {Awaited<ReturnType<typeof send>>} ticket */
function show({ receipt, code, dueAt }) {
  part("receipt").textContent = receipt;
  part("code").textContent = code;
  part("due").textContent = new Date(dueAt).toLocaleString(root.lang);
  form?.setAttribute("hidden", "");
  part("ticket").hidden = false;
  part("ticket").focus();
}
form?.addEventListener("submit", (event) => {
  event.preventDefault();
  say("");
  const sent = send(new FormData(form), (path, init) => fetch(path, init), key);
  sent.then(show, (/** @type {unknown} */ error) => {
    const known = error instanceof Error && ["LINK", "NAME"].includes(error.message);
    say(known ? error.message : "LATER");
  });
});
