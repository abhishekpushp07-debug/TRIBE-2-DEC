// VD-416 (plan 07): what a start of a word may become. The worker writes the lines; this process holds those of a language in
// memory and asks the database one thing for each start nobody asked lately: which of them may still be shown.
import { Controller, Get, Req, Res } from "@nestjs/common";
import { SuggestQuery, validate } from "@tribe/validators";
import type { Request, Response } from "express";
import { db } from "../../db";
import { sendProblem } from "../../problem";
import { Page, publicJson } from "../edge";
import { keyRules } from "./search-key";
import { type Line, Lines } from "./suggest-list";

const SHOWN = 8;
/** Read beyond those shown, for the ones that were withdrawn since the list was made. */
const READ = 24;

/** $1 the language, $2 every drama and channel behind the lines, $3 the key of each line. */
const CHECK = `
  select (select made_at::text from app.word_lists where kind = 'suggest' and language = $1) as made_at,
    array(select e.id from app.eligible_dramas e where e.id = any ($2::uuid[]) and e.rating <> 'UA16')
      || array(select c.id from app.channels c where c.id = any ($2::uuid[]) and c.state = 'active') as live,
    array(select app.word_is_out(word) from unnest($3::text[]) with ordinality as line (word, n) order by n) as out`;
interface Checked {
  made_at: string | null;
  live: string[];
  out: boolean[];
}
const LINES =
  "select made_at::text, lines from app.word_lists where kind = 'suggest' and language = $1";

/** The database has a queue as long as its pool: suggestions stand back for searches and plays until VD-909 decides it. */
const QUEUE = 10;
const busy = (): boolean => db().waitingCount >= QUEUE;

@Controller("api/v1/public")
export class SuggestController {
  /** By language, with the reading of a newer one that is on its way. */
  private readonly held = new Map<string, Promise<Lines>>();

  @Get("suggest")
  async page(@Req() req: Request, @Res() res: Response): Promise<void> {
    const asked = validate(SuggestQuery, req.query);
    if (!asked.ok) {
      sendProblem(res, "VALIDATION_FAILED", { issues: asked.issues });
      return;
    }
    if (busy()) {
      res.set("cache-control", "public, max-age=0, s-maxage=2").json({ suggestions: [] });
      return;
    }
    const { q, language } = asked.value;
    const key = `suggest:${language}:${q}`;
    await publicJson(req, res, key, "search", () => this.find(asked.value));
  }

  private async find({ q, language }: SuggestQuery): Promise<Page> {
    const [rule] = await keyRules();
    const sound = rule?.sound(q) ?? "";
    if (!rule || sound === "") return new Page({ suggestions: [] });
    const forms = [sound, rule.mapped(sound)];
    const now = await this.check(language, forms);
    if (now.fresh) return now.page;
    this.held.set(language, this.read(language));
    return (await this.check(language, forms)).page;
  }

  /** The lines as this process holds them, without those that are gone, and whether they are those of the newest list. */
  private async check(
    language: string,
    forms: readonly string[],
  ): Promise<{ page: Page; fresh: boolean }> {
    const list = await this.held.get(language);
    const lines = list?.find(forms, READ) ?? [];
    const about = lines.flatMap((line) => line.about);
    const words = lines.map((line) => line.forms.at(-1) ?? "");
    const { rows } = await db().query<Checked>(CHECK, [language, about, words]);
    const { made_at: madeAt, live, out } = rows[0] ?? { made_at: null, live: [], out: [] };
    const shown = lines
      .filter((line, i) => out[i] !== true && line.about.some((id) => live.includes(id)))
      .slice(0, SHOWN);
    const page = new Page(
      { suggestions: shown.map(told) },
      { about: shown.flatMap((line) => line.about) },
    );
    return { page, fresh: madeAt === null || madeAt === list?.madeAt };
  }

  private async read(language: string): Promise<Lines> {
    const { rows } = await db().query<{ made_at: string; lines: Line[] }>(LINES, [language]);
    return new Lines(rows[0]?.made_at ?? "", rows[0]?.lines ?? []);
  }
}
/** A word opens a search; a drama or a channel has an address of its own. */
const told = ({ kind, text, about }: Line): object => ({
  kind,
  text,
  id: kind === "word" ? null : about[0],
});
