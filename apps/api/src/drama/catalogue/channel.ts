// VD-106, VD-107, VD-714 (plan 07): one channel for each account, a handle that stays with its channel for good, and a name
// that waits for a person when it copies a protected one.
import { Controller, Get, Patch, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import type { PoolClient } from "pg";
import { AppealInput, ChannelEdit, ChannelInput } from "@tribe/validators";
import { db, withActor } from "../../db";
import { Refused, expected, input, perform, signed } from "./reply";

const HANDLES = 10; // a channel keeps every handle it ever had, so the number of them has an end

/** The last name that did not go in, or null. */
type Wish = {
  name: string;
  state: "waiting" | "refused";
  due_at: string;
  appeal: string | null;
} | null;
interface Channel {
  id: string;
  handle: string;
  name: string;
  bio: string;
  state: string;
  verified: boolean;
  revision: number;
  created_at: Date;
  waiting: Wish;
}
async function mine(c: PoolClient): Promise<Channel | null> {
  const found = await c.query<Channel>(
    `select c.id, h.handle, c.name, c.bio, c.state, c.verified, c.revision, c.created_at, app.my_wish() as waiting
     from app.channels c join app.handles h on h.channel_id = c.id and h.current
     where c.owner_id = (select app.me())`,
  );
  return found.rows[0] ?? null;
}
async function owned(c: PoolClient): Promise<Channel> {
  const channel = await mine(c);
  if (!channel) throw new Refused("NOT_FOUND");
  return channel;
}

/** Makes `handle` the channel's current one. The caller holds the channel's row, so the count below cannot be raced. */
async function claim(c: PoolClient, channel: string, handle: string): Promise<void> {
  await c.query("update app.handles set current = false where channel_id = $1 and current", [
    channel,
  ]);
  const back = await c.query(
    "update app.handles set current = true where channel_id = $1 and handle = $2",
    [channel, handle],
  );
  if (back.rowCount === 1) return;
  const had = await c.query("select from app.handles where channel_id = $1", [channel]);
  if ((had.rowCount ?? 0) >= HANDLES) throw new Refused("MOVE_REFUSED");
  await c.query("insert into app.handles (handle, channel_id) values ($1, $2)", [handle, channel]);
}

@Controller("api/v1/me/channel")
export class ChannelController {
  @Get()
  read(@Res() res: Response): Promise<void> {
    return signed(res, async (me) => {
      res.json(await withActor(db(), me.ctx, owned));
    });
  }

  @Post()
  create(@Req() req: Request, @Res() res: Response): Promise<void> {
    return signed(res, (me) => {
      const body = input(ChannelInput, req);
      return perform(req, res, {
        me,
        operation: "channel.create",
        body,
        effect: async (c) => {
          const made = await c.query<{ id: string }>(
            "insert into app.channels (owner_id, name, bio) values ($1, $2, $3) returning id",
            [me.accountId, body.name, body.bio ?? ""],
          );
          const id = made.rows[0]?.id ?? "";
          await claim(c, id, body.handle);
          return { status: 201, ref: { id } };
        },
        render: mine,
      });
    });
  }

  @Patch()
  edit(@Req() req: Request, @Res() res: Response): Promise<void> {
    return signed(res, async (me) => {
      const { handle, name, bio } = input(ChannelEdit, req);
      const revision = expected(req);
      const channel = await withActor(db(), me.ctx, async (c) => {
        const { id, state } = await owned(c);
        if (state !== "active") throw new Refused("CHANNEL_SUSPENDED");
        const changed = await c.query(
          `update app.channels set name = coalesce($3, name), bio = coalesce($4, bio), revision = revision + 1
           where id = $1 and revision = $2`,
          [id, revision, name, bio],
        );
        if (changed.rowCount !== 1) throw new Refused("REVISION_CHANGED");
        if (handle !== undefined) await claim(c, id, handle);
        return owned(c);
      });
      res.status(name === undefined || name === channel.name ? 200 : 202).json(channel);
    });
  }

  @Post("name/appeal")
  appeal(@Req() req: Request, @Res() res: Response): Promise<void> {
    return signed(res, (me) => {
      const body = input(AppealInput, req);
      return perform(req, res, {
        me,
        operation: "channel.name.appeal",
        body,
        effect: async (c) => {
          await c.query("select app.appeal_name($1)", [body.text]);
          return { status: 200, ref: {} };
        },
        render: mine,
      });
    });
  }
}
