// VD-714.01: a report about a copied name or face, by anybody, without an account. It says whom it concerns and asks for no document.

/** @typedef {(path: string, init?: RequestInit) => Promise<Response>} Get */
/** @param {unknown} json @returns {Map<string, unknown>} */
const membersOf = (json) =>
  new Map(Object.entries({ ...(typeof json === "object" ? json : null) }));

/** What a link or an @name stands for. @param {string} link @param {Get} get */
async function targetOf(link, get) {
  const [last = ""] = link
    .replace(/[?#].*$/u, "")
    .split("/")
    .filter(Boolean)
    .slice(-1);
  const name = encodeURIComponent(last.replace(/^@/u, ""));
  for (const place of [`channels/${name.toLowerCase()}`, `s/${name}`]) {
    const answer = await get(`/api/v1/public/${place}`);
    if (answer.ok) {
      const found = membersOf(await answer.json());
      const episode = membersOf(found.get("episode")).get("id");
      if (episode !== undefined) return { kind: "episode", id: episode };
      const drama = found.get("drama_id");
      return drama === undefined
        ? { kind: "channel", id: found.get("id") }
        : { kind: "drama", id: drama };
    }
    if (answer.status > 410) throw new Error("LATER");
  }
  throw new Error("LINK");
}
/** Sends the form and answers the ticket. The same key goes with every try, so a second tap makes no second report.
 * @param {FormData} form @param {Get} get @param {string} key */
export async function send(form, get, key) {
  /** @param {string} field */
  const given = (field) => {
    const value = form.get(field);
    return typeof value === "string" ? value.trim() : "";
  };
  const [name, contact] = [given("name"), given("contact")];
  if (name === "") throw new Error("NAME");
  const report = {
    ...(await targetOf(given("link"), get)),
    category: "impersonation",
    text: given("words"),
    about: { who: given("who"), name },
    ...(contact.length > 2 && { contact }),
  };
  const headers = { "content-type": "application/json", "idempotency-key": key };
  const init = { method: "POST", headers, body: JSON.stringify(report) };
  const answer = await get("/api/v1/public/reports", init);
  if (!answer.ok) throw new Error("LATER");
  const ticket = membersOf(await answer.json());
  /** @param {string} member */
  const said = (member) => String(ticket.get(member));
  return { receipt: said("receipt"), code: said("code"), dueAt: said("dueAt") };
}
