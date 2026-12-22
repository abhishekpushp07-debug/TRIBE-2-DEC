// VD-619.08: an order for a drama whose creator switched its plan on, and the door for the supplier's messages about it.
import { Controller, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import type { PoolClient } from "pg";
import { sendProblem } from "../../problem";
import { pathId, perform, Refused, signed } from "../catalogue/reply";
import { take, till } from "./pay";

interface Order {
  id: string;
  price_rupees: number;
  currency: string;
  access_days: number | null;
}
const ORDER = `select id, (price_paise / 100)::int as price_rupees, currency, access_days
  from app.sell_orders where id = $1`;
async function place(c: PoolClient, drama: string): Promise<string> {
  const { rows } = await c.query<{ id: string }>("select app.place_order($1) as id", [drama]);
  return String(rows[0]?.id);
}
const bytesOf = (req: Request): Uint8Array =>
  "rawBody" in req && Buffer.isBuffer(req.rawBody) ? req.rawBody : Buffer.alloc(0);

@Controller("api/v1")
export class OrderController {
  @Post("dramas/:id/order")
  order(@Req() req: Request, @Res() res: Response): Promise<void> {
    return signed(res, (me) => {
      if (till() === null) throw new Refused("NOT_FOUND");
      const drama = pathId(req);
      return perform(req, res, {
        me,
        operation: "order.place",
        body: { drama },
        effect: async (c) => ({ status: 201, ref: { id: await place(c, drama) } }),
        render: async (c, { id }) => (await c.query<Order>(ORDER, [id])).rows[0],
      });
    });
  }

  @Post("payments/events")
  async event(@Req() req: Request, @Res() res: Response): Promise<void> {
    const endpoint = till();
    if (endpoint === null) {
      sendProblem(res, "NOT_FOUND");
      return;
    }
    const signature = req.get("x-pay-signature") ?? "";
    const reply = await take(endpoint, { bytes: bytesOf(req), signature });
    if (reply.status === 200) res.status(200).json({ result: reply.result });
    else sendProblem(res, reply.status === 400 ? "SIGNATURE_INVALID" : "INTAKE_UNAVAILABLE");
  }
}
