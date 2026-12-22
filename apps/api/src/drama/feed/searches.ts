// VD-418 (plan 07): a member's own searches. The phone sends what he typed, because the search itself is a shared answer that
// knows nobody; the database keeps it for him alone (0044). The words travel in the body: an address may stand in a log.
import { Body, Controller, Get, Post, Put, Res } from "@nestjs/common";
import { signOf } from "@tribe/policy";
import { ClearSearchesInput, SearchSettingsInput, SearchesInput, tidied } from "@tribe/validators";
import type { Response } from "express";
import type { PoolClient } from "pg";
import { db, withActor } from "../../db";
import { caller, sentBody } from "../social/input";
import { keyRules } from "./search-key";

const RECENT = `
  select coalesce(upper_inf(s.away), false) as paused, s.months, (
    select coalesce(json_agg(json_build_object('word', word, 'at', at) order by at desc, word), '[]')
    from (select word, at from app.searches where account_id = $1 and word is not null order by at desc, word limit 20) last) as searches
  from (select $1::uuid as id) me left join app.search_settings s on s.account_id = me.id`;

/** A number, an address or a handle may name a person: such a word is kept for its member and never counted. */
const PERSONAL = /@|(?:\p{Nd}\P{Nd}*){6}/u;
const isPersonal = (typed: string): boolean => PERSONAL.test(typed) || signOf(typed) !== null;

const RANGES = { hour: "1 hour", day: "1 day", all: null } as const;
async function clear(c: PoolClient, account: string, what: ClearSearchesInput): Promise<void> {
  if ("word" in what) {
    await c.query("select app.clear_searches(null, $1)", [what.word]);
    return;
  }
  const since = RANGES[what.range];
  await c.query("select app.clear_searches($1, null)", [since]);
  if (!what.watched) return;
  await c.query("select set_config('try.viewer_id', $1, true)", [account]);
  await c.query(
    "delete from app.watch_state where viewer_id = $1 and ($2::interval is null or seen_at > now() - $2)",
    [account, since],
  );
}

@Controller("api/v1/me/searches")
export class SearchesController {
  @Get()
  async read(@Res() res: Response): Promise<void> {
    await this.answer(res, () => Promise.resolve());
  }

  @Post()
  async keep(@Body() body: unknown, @Res() res: Response): Promise<void> {
    const sent = caller(res) && sentBody(res, SearchesInput, body);
    if (!sent) return;
    const [rule] = await keyRules();
    const { language, searches } = sent;
    const words = searches.map(({ word }) => tidied(word));
    const keys = searches.map(({ word }, i) => (isPersonal(word) ? "" : rule?.key(words[i] ?? "")));
    const [ago, empty] = [searches.map((one) => one.ago), searches.map((one) => one.empty)];
    await this.answer(res, (c) =>
      c.query("select app.keep_searches($1, $2, $3, $4, $5)", [language, words, keys, ago, empty]),
    );
  }

  @Post("clear")
  async clear(@Body() body: unknown, @Res() res: Response): Promise<void> {
    const what = caller(res) && sentBody(res, ClearSearchesInput, body);
    if (what) await this.answer(res, (c, account) => clear(c, account, what));
  }

  @Put("settings")
  async set(@Body() body: unknown, @Res() res: Response): Promise<void> {
    const sent = caller(res) && sentBody(res, SearchSettingsInput, body);
    if (!sent) return;
    const { paused, months } = sent;
    await this.answer(res, async (c, account) => {
      if (paused !== undefined) await c.query("select app.pause_searches($1)", [paused]);
      if (months !== undefined)
        await c.query(
          "insert into app.search_settings (account_id, months) values ($1, $2) on conflict (account_id) do update set months = excluded.months",
          [account, months],
        );
    });
  }

  /** Every answer is the list as it is after the change. */
  private async answer(
    res: Response,
    change: (c: PoolClient, account: string) => Promise<unknown>,
  ): Promise<void> {
    const session = caller(res);
    if (!session) return;
    const read = await withActor(db(), session.ctx, async (c) => {
      await change(c, session.accountId);
      return c.query(RECENT, [session.accountId]);
    });
    res.status(200).json(read.rows[0]);
  }
}
