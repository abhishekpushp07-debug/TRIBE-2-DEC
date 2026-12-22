// VD-223.12: after a change of the word lists everything public or planned is read again, one batch at a time beside the other
// rounds, for the whole of it takes minutes. A public text stays where it is; a word that was not known in it makes a case.
import { readingOf } from "@tribe/policy";
import type { Outbox } from "./tx";
import type { Log } from "./index";

const FIRST = "00000000-0000-0000-0000-000000000000";
interface Text {
  id: string;
  language: string | null;
  text: string;
}
const BATCH =
  "select kind, id, owner_id, language, field, shown, body as text from app.live_texts($1)";

/** Reads one batch; answers whether more is waiting. A worker that restarts begins again: what it has read makes no second case. */
export function rereader(outbox: Outbox, log: Log): () => Promise<boolean> {
  let round = { edition: 0, after: FIRST, texts: 0, cases: 0 };
  return () =>
    outbox.tx("reread", async (c) => {
      const changed = await c.query<{ edition: number }>(
        "select edition from app.word_state where edition > read",
      );
      const [now] = changed.rows;
      if (now === undefined) return false;
      const edition = round.edition === 0 ? now.edition : round.edition;
      const { rows } = await c.query<Text>(BATCH, [round.after]);
      const last = rows.at(-1);
      if (last === undefined) {
        await c.query("select app.reread_done($1)", [edition]);
        log("words_reread", { ...round });
        round = { edition: 0, after: FIRST, texts: 0, cases: 0 };
        return false;
      }
      const asked = rows.map((row) => ({ ...row, ...readingOf(row.text, row.language) }));
      const made = await c.query<{ n: number }>("select app.reread_texts($1) as n", [
        JSON.stringify(asked),
      ]);
      const cases = round.cases + (made.rows[0]?.n ?? 0);
      round = { edition, after: last.id, texts: round.texts + rows.length, cases };
      return true;
    });
}
