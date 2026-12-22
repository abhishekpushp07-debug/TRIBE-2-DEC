// VD-624.07: a picture or a short clip beside a question to our staff. Its bytes go from the phone to the store alone; the media worker
// draws it again; an address to see it goes to the creator or to the staff member on the ticket, for a minute.
import { Controller, Get, Post, Req, Res } from "@nestjs/common";
import { type Store, StoreUnavailable } from "@tribe/store";
import { TICKET_FILE_BYTES, TicketFileInput } from "@tribe/validators";
import type { Request, Response } from "express";
import { type ActorContext, db, withActor } from "../../db";
import { Refused } from "../../problem";
import { input, pathId, signed } from "../catalogue/reply";
import { configuredStore } from "./flow";

const SEEN_SECONDS = 60;
const FILE = `select state, type, bytes, checksum, sent_key, clean_key from app.ticket_files where ticket_id = $1 and id = $2`;
interface File {
  state: string;
  type: string;
  bytes: number;
  checksum: string;
  sent_key: string | null;
  clean_key: string | null;
}
interface Place {
  id: string;
  key: string;
}
export interface Clean {
  key: string;
  type: string;
}

/** Row security shows a file to those alone who may see its ticket. */
async function ownFile(me: ActorContext, req: Request): Promise<File> {
  const args = [pathId(req), pathId(req, "file")];
  const { rows } = await withActor(db(), me, (c) => c.query<File>(FILE, args));
  if (rows[0] === undefined) throw new Refused("NOT_FOUND");
  return rows[0];
}
/** Whether the store holds exactly what was promised. */
async function arrived(
  store: Store | null,
  { sent_key: key, bytes, checksum }: File,
): Promise<boolean> {
  if (store === null) throw new Refused("STORE_UNAVAILABLE");
  try {
    const found = key === null ? null : await store.head(key);
    return found?.bytes === bytes && found.checksum === checksum;
  } catch (error) {
    if (error instanceof StoreUnavailable) throw new Refused("STORE_UNAVAILABLE");
    throw error;
  }
}
/** An address that opens the drawn file for a minute. */
export async function shown(
  store: Store | null,
  { key, type }: Clean,
): Promise<{ url: string; type: string }> {
  if (store === null) throw new Refused("STORE_UNAVAILABLE");
  return { url: await store.signGet(key, SEEN_SECONDS), type };
}

@Controller("api/v1/me/studio/tickets/:id/files")
export class TicketFilesController {
  readonly #store = configuredStore();

  @Post()
  start(@Req() req: Request, @Res() res: Response): Promise<void> {
    return signed(res, async (me) => {
      const [ticket, { type, bytes, checksum }] = [pathId(req), input(TicketFileInput, req)];
      if (bytes > TICKET_FILE_BYTES)
        throw new Refused("UPLOAD_TOO_LARGE", { max_bytes: TICKET_FILE_BYTES });
      const store = this.#store;
      if (store === null) throw new Refused("STORE_UNAVAILABLE");
      const sql = "select id, key from app.ticket_file_start($1, $2, $3, $4)";
      const args = [ticket, type, bytes, checksum];
      const { rows } = await withActor(db(), me.ctx, (c) => c.query<Place>(sql, args));
      if (rows[0] === undefined) throw new Refused("LIST_LIMIT");
      const { id, key } = rows[0];
      const grant = await store.signPut({ key, bytes, checksum, type });
      res.status(201).json({ id, ...grant });
    });
  }

  @Post(":file/finish")
  finish(@Req() req: Request, @Res() res: Response): Promise<void> {
    return signed(res, async (me) => {
      const file = await ownFile(me.ctx, req);
      const args = [pathId(req), pathId(req, "file")];
      if (file.state === "sending") {
        if (!(await arrived(this.#store, file))) throw new Refused("UPLOAD_INCOMPLETE");
        const sql = "select app.ticket_file_sent($1, $2)";
        await withActor(db(), me.ctx, (c) => c.query(sql, args));
      }
      const state = file.state === "sending" ? "checking" : file.state;
      res.status(200).json({ id: args[1], state });
    });
  }

  @Get(":file")
  see(@Req() req: Request, @Res() res: Response): Promise<void> {
    return signed(res, async (me) => {
      const { clean_key: key, type } = await ownFile(me.ctx, req);
      if (key === null) throw new Refused("NOT_FOUND");
      res.json(await shown(this.#store, { key, type }));
    });
  }
}
