// VD-705.06: an order of a court or an officer has three hours from its arrival, whatever it lacks; what it lacks is named.
// Its papers go from the desk straight to the store: the first call gives the address, the next one enters what has arrived.
import { Controller, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { type Grant, StoreUnavailable } from "@tribe/store";
import { OrderInput, PaperInput } from "@tribe/validators";
import { sendProblem } from "../../problem";
import { configuredStore } from "../uploads/flow";
import { bodyOf, idAndBody } from "./kit";
import { asStaff, may, oneRow } from "./staff";

const ENTER = `select case_id as "caseId", missing from app.order_enter($1)`;
const PAPER = "select app.order_paper($1, $2) as missing";

@Controller("api/v1/staff/orders")
export class OrdersController {
  readonly #store = configuredStore();

  /** Where to send this paper, or null when the store has it. The store is asked for staff alone, and before the transaction. */
  async #missing(res: Response, id: string, paper: PaperInput): Promise<Grant | null> {
    if (!(await may(res, "addPaper"))) return null;
    if (this.#store === null) throw new StoreUnavailable("no store");
    const { sha256, bytes, type } = paper;
    const key = `m/orders/${id}/${sha256}`; // named after its bytes, which the signed address holds the sender to
    if ((await this.#store.head(key)) !== null) return null;
    const checksum = Buffer.from(sha256, "hex").toString("base64");
    return this.#store.signPut({ key, bytes, checksum, type });
  }

  @Post() async enter(@Req() req: Request, @Res() res: Response): Promise<void> {
    const input = bodyOf(OrderInput, req, res);
    if (input !== null) await asStaff(res, "enterOrder", oneRow(ENTER, [input]));
  }

  @Post(":id/papers") async paper(@Req() req: Request, @Res() res: Response): Promise<void> {
    const given = idAndBody(PaperInput, req, res);
    if (given === null) return;
    const { id, input } = given;
    try {
      const upload = await this.#missing(res, id, input);
      const enter = oneRow(PAPER, [id, upload === null ? input : null]);
      await asStaff(res, "addPaper", async (c) => ({ ...(await enter(c)), upload }));
    } catch (error) {
      if (!(error instanceof StoreUnavailable)) throw error;
      sendProblem(res, "STORE_UNAVAILABLE", {}, { "retry-after": "5" });
    }
  }
}
