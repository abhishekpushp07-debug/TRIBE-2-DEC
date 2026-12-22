// VD-517: block the writer of a comment. A creator's block covers all their dramas; a blocked viewer still watches, and no
// answer tells them. The blocker sees a block id and a channel name, never an account id.
import { Controller, Delete, Get, Param, Put, Res } from "@nestjs/common";
import type { Response } from "express";
import { db, withActor } from "../../db";
import { caller, reply } from "./input";
import { myItems } from "./mine";

const WRITER =
  "select account_id from app.comments where id = $1 and account_id <> $2 and state <> 'deleted'";
// The same lock a post takes (0032), so a comment sent in this instant is either refused or hidden below.
const LOCK = "select pg_advisory_xact_lock(hashtextextended($1::text, 32))";
const BLOCK =
  "insert into app.blocks (owner_id, account_id) values ($1, $2) on conflict (owner_id, account_id) do nothing";
const HIDE =
  "update app.comments set state = 'hidden' where owner_id = $1 and account_id = $2 and state in ('shown', 'held')";
const MINE = `select b.id, ch.name, b.created_at from app.blocks b
  left join app.channels ch on ch.owner_id = b.account_id and ch.state = 'active'
  where b.owner_id = $1 order by b.created_at desc limit 500`;

@Controller("api/v1/me")
export class BlocksController {
  @Put("comments/:id/block")
  async block(@Param("id") id: string, @Res() res: Response): Promise<void> {
    const session = caller(res, id);
    if (!session) return;
    const me = session.accountId;
    const done = await withActor(db(), session.ctx, async (c) => {
      const found = await c.query<{ account_id: string }>(WRITER, [id, me]);
      const [writer] = found.rows;
      if (!writer) return null;
      await c.query(LOCK, [writer.account_id]);
      await c.query(BLOCK, [me, writer.account_id]);
      await c.query(HIDE, [me, writer.account_id]);
      return { on: true };
    });
    reply(res, done);
  }

  @Get("blocks")
  mine(@Res() res: Response): Promise<void> {
    return myItems(res, MINE);
  }

  @Delete("blocks/:id")
  async lift(@Param("id") id: string, @Res() res: Response): Promise<void> {
    const session = caller(res, id);
    if (!session) return;
    await withActor(db(), session.ctx, (c) =>
      c.query("delete from app.blocks where id = $1 and owner_id = $2", [id, session.accountId]),
    );
    reply(res, { on: false });
  }
}
