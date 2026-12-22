// VD-720. One zip with everything the list of tables says about a person: a page to read, and CSV and JSON with the same rows.
import type { Clock } from "@tribe/policy";
import type { Outbox } from "../outbox";
import type { Log } from ".";
import { zip } from "./zip";

type Row = Record<string, unknown>;
interface Sheet {
  relation: string;
  label: string;
  rows: Row[];
}
/** What a person reads on the page; the whole of a longer table lies beside it. */
const SHOWN = 500;

const plain = (value: unknown): string => {
  if (value === null || value === undefined) return "";
  return typeof value === "string" ? value : JSON.stringify(value);
};
/** Quoted, and a text that a sheet would run as a formula gets an apostrophe in front. */
const cell = (value: unknown): string => {
  const text = plain(value);
  const safe = typeof value === "string" && /^[=+\-@\t\r]/u.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
};
function csv(rows: readonly Row[]): string {
  const names = Object.keys(rows[0] ?? {});
  const lines = [names.map(cell), ...rows.map((r) => names.map((n) => cell(r[n])))];
  return `\uFEFF${lines.map((l) => l.join(",")).join("\r\n")}\r\n`; // the mark tells a sheet that this is UTF-8
}
const html = (value: unknown): string =>
  plain(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
function table({ relation, label, rows }: Sheet): string {
  const names = Object.keys(rows[0] ?? {});
  const row = (tag: string, cells: string[]): string =>
    `<tr>${cells.map((c) => `<${tag}>${c}</${tag}>`).join("")}</tr>`;
  const body = rows.slice(0, SHOWN).map((r) =>
    row(
      "td",
      names.map((n) => html(r[n])),
    ),
  );
  const more = rows.length > SHOWN ? `<p>+${rows.length - SHOWN}: ${relation}.csv</p>` : "";
  const grid =
    rows.length > 0 ? `<table>${row("th", names.map(html))}${body.join("")}</table>` : "";
  return `<h2>${html(label)} (${relation}: ${rows.length})</h2>${grid}${more}`;
}
function page(sheets: readonly Sheet[], day: string): string {
  const style =
    "body{font:16px/1.5 sans-serif;margin:2em}table{border-collapse:collapse;display:block;overflow-x:auto}td,th{border:1px solid #999;padding:4px 8px;text-align:left}";
  const intro = `<p>This is what we keep about you on ${day}. The same rows lie beside this page as CSV and JSON.</p>
<p lang="hi">${day} को हमारे पास आपके बारे में यह जानकारी है। यही पंक्तियाँ इस पेज के साथ CSV और JSON में भी हैं।</p>`;
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>My data / मेरा डेटा</title><style>${style}</style><h1>My data / मेरा डेटा</h1>${intro}${sheets.map(table).join("\n")}</html>`;
}

const ROWS = "select app.export_rows($1, $2) as rows";
/** Every table or none: a table that cannot be read throws, and the request stays open for the next round. */
async function sheetsOf(outbox: Outbox, account: string): Promise<Sheet[]> {
  const named = `select relation, label from app.data_map
    where takes is not null and to_regclass('app.' || relation) is not null order by relation`;
  return outbox.tx("safety.export", async (c) => {
    const { rows: lines } = await c.query<{ relation: string; label: string }>(named);
    const sheets: Sheet[] = [];
    for (const { relation, label } of lines) {
      const { rows } = await c.query<{ rows: Row[] }>(ROWS, [account, relation]);
      sheets.push({ relation, label, rows: rows[0]?.rows ?? [] });
    }
    return sheets;
  });
}
export async function build(outbox: Outbox, account: string, day: string): Promise<Buffer> {
  const sheets = await sheetsOf(outbox, account);
  const files = sheets.flatMap(({ relation, rows }): [string, string][] => [
    [`${relation}.json`, JSON.stringify(rows, null, 1)],
    [`${relation}.csv`, csv(rows)],
  ]);
  return zip(new Map([["index.html", page(sheets, day)], ...files]));
}

const OPEN =
  "select id, account_id from app.exports where state = 'asked' order by asked_at limit 20";
export async function makeExports(outbox: Outbox, clock: Clock, log: Log): Promise<void> {
  const now = clock.now();
  await outbox.tx("safety.export", (c) => c.query("select app.export_end($1)", [now]));
  const { rows } = await outbox.tx("safety.export", (c) =>
    c.query<{ id: string; account_id: string }>(OPEN),
  );
  for (const { id, account_id: account } of rows) {
    try {
      const file = await build(outbox, account, now.toISOString().slice(0, 10));
      await outbox.tx("safety.export", (c) =>
        c.query("select app.export_save($1, $2, $3)", [id, file, now]),
      );
    } catch (error) {
      log("export_failed", { export: id, error: error instanceof Error ? error.message : "error" });
    }
  }
}
