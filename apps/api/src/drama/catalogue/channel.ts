// VD-106, VD-107 (plan 07): one channel for each account, and a handle that stays with its channel for good.
import { Controller, Get, Patch, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import type { PoolClient } from "pg";
import { ChannelEdit, ChannelInput } from "@tribe/validators";
import { db, withActor } from "../../db";
import { fitName } from "../social/names";
import { Refused, expected, input, perform, signed } from "./reply";
import { HELD_TEXTS, type HeldText, passed } from "./texts";

const HANDLES = 10; // a channel keeps every handle it ever had, so the number of them has an end

interface Channel {
  id: string;
  handle: string;
  name: string;
  bio: string;
  state: string;
  revision: number;
  created_at: Date;
  held_texts: HeldText[];
}
async function mine(c: PoolClient): Promise<Channel | null> {
  const found = await c.query<Channel>(
    `select c.id, h.handle, c.name, c.bio, c.state, c.revision, c.created_at, ${HELD_TEXTS("c.id")}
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
  if (!(await fitName(c, handle)))
    throw new Refused("TEXT_REFUSED", { issues: [{ path: "handle", code: "held" }] });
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

/** What passed stands in public now; the rest waits (VD-223). */
async function write(
  c: PoolClient,
  id: string,
  body: { name: string | undefined; bio: string | undefined },
): Promise<void> {
  const fit = await passed(c, { kind: "channel", id, language: null }, body);
  await c.query(
    "update app.channels c set (name, bio) = (select name, bio from jsonb_populate_record(c, $2::jsonb)) where id = $1",
    [id, JSON.stringify(fit)],
  );
}
/** A new channel is called by its handle until its own name has passed (VD-223): it is public from its first moment. */
async function make(
  c: PoolClient,
  owner: string,
  { handle, name, bio = "" }: { handle: string; name: string; bio?: string | undefined },
): Promise<string> {
  const made = await c.query<{ id: string }>(
    "insert into app.channels (owner_id, name) values ($1, $2) returning id",
    [owner, handle],
  );
  const id = made.rows[0]?.id ?? "";
  await claim(c, id, handle);
  await passed(c, { kind: "channel", id, language: null }, { name: handle });
  await write(c, id, { name, bio });
  return id;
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
        effect: async (c) => ({ status: 201, ref: { id: await make(c, me.accountId, body) } }),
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
          "update app.channels set revision = revision + 1 where id = $1 and revision = $2",
          [id, revision],
        );
        if (changed.rowCount !== 1) throw new Refused("REVISION_CHANGED");
        await write(c, id, { name, bio });
        if (handle !== undefined) await claim(c, id, handle);
        return owned(c);
      });
      res.json(channel);
    });
  }
}
