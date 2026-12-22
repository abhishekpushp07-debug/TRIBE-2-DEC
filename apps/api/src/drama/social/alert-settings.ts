// VD-520.03, VD-521.04: when my phones may ring and about what. One row a person; without it app.alert_choice() (0148) answers.
import { Body, Controller, Get, Patch, Res } from "@nestjs/common";
import type { Response } from "express";
import type { PoolClient } from "pg";
import { AlertSettingsInput } from "@tribe/validators";
import { db, withActor } from "../../db";
import { caller, reply, sentBody } from "./input";

/** The switches and the kinds of alert they stand for; the last three are a creator's. */
const KINDS = {
  episodes: "episode",
  premieres: "premiere",
  replies: "reply",
  mentions: "mention",
  hearts: "heart",
  live: "live",
  held: "held",
  failed: "failed",
} as const;
const VIEWER = ["episodes", "premieres", "replies", "mentions", "hearts"] as const;
const NAMES = [...VIEWER, "live", "held", "failed"] as const;
const time = (name: string) => `to_char(s.${name}, 'HH24:MI') as ${name}`;
const READ = `select s.hours, ${["quiet_from", "quiet_until", "digest_time"].map(time).join(", ")},
    ${NAMES.map((name) => `not '${KINDS[name]}' = any (s.off) as ${name}`).join(", ")},
    '{"on": true, "why": "ACCOUNT_SAFETY"}'::json as safety
  from app.alert_choice($1) s`;
// $6 are the kinds switched on, $7 those switched off. Two phones at once: each changes only what it names.
const WRITE = `insert into app.alert_settings as t (account_id, hours, quiet_from, quiet_until, digest_time, off)
  select s.account_id, coalesce($2, s.hours), coalesce($3, s.quiet_from), coalesce($4, s.quiet_until), coalesce($5, s.digest_time), $7
    from app.alert_choice($1) s
  on conflict (account_id) do update set hours = coalesce($2, t.hours), quiet_from = coalesce($3, t.quiet_from),
    quiet_until = coalesce($4, t.quiet_until), digest_time = coalesce($5, t.digest_time),
    off = array((select unnest(t.off) except select unnest($6::text[])) union select unnest($7::text[]))`;

async function mine(c: PoolClient, account: string): Promise<object | undefined> {
  const { rows } = await c.query<object>(READ, [account]);
  return rows[0];
}

@Controller("api/v1/me/alert-settings")
export class AlertSettingsController {
  @Get()
  async read(@Res() res: Response): Promise<void> {
    const session = caller(res);
    if (!session) return;
    reply(res, await withActor(db(), session.ctx, (c) => mine(c, session.accountId)));
  }

  @Patch()
  async change(@Body() body: unknown, @Res() res: Response): Promise<void> {
    const session = caller(res);
    const sent = session && sentBody(res, AlertSettingsInput, body);
    if (!sent) return;
    const switched = (on: boolean) =>
      NAMES.filter((name) => sent[name] === on).map((n) => KINDS[n]);
    const { hours, quiet_from, quiet_until, digest_time } = sent;
    const times = [quiet_from, quiet_until, digest_time];
    const values = [session.accountId, hours, ...times, switched(true), switched(false)];
    const settings = await withActor(db(), session.ctx, async (c) => {
      await c.query(WRITE, values);
      return await mine(c, session.accountId);
    });
    reply(res, settings);
  }
}
