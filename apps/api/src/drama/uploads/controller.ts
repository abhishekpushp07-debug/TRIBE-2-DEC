// VD-202 to VD-205. The five doors of an upload. Signed addresses go to the caller alone and are never logged.
import { Body, Controller, Delete, Get, Param, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { UploadPartsInput, UploadStartInput, validate } from "@tribe/validators";
import { answer } from "../../commands";
import { sendProblem } from "../../problem";
import { isId, signedIn, strict } from "../shared";
import * as flow from "./flow";
import { Refusal } from "./rows";

type Outcome = Parameters<typeof answer>[1];
type Work<T> = (desk: flow.Desk) => Promise<T>;
interface Call {
  res: Response;
  id: string;
  /** `strict` reads the session from its row, not from the token. */
  live?: typeof strict;
}

function valid<T>(schema: Parameters<typeof validate<T>>[0], body: unknown): T {
  const found = validate(schema, body);
  if (found.ok) return found.value;
  throw new Refusal("VALIDATION_FAILED", { issues: found.issues });
}

@Controller("api/v1")
export class UploadsController {
  readonly #store = flow.configuredStore();

  /** A live session, a well-formed id and a store that is on; then the work, or one catalogued problem. */
  async #run({ res, id, live }: Call, work: Work<Outcome>): Promise<void> {
    const session = live ? await live(res) : signedIn(res);
    if (!session) return;
    try {
      if (!isId(id)) throw new Refusal("NOT_FOUND");
      if (!this.#store) throw new Refusal("STORE_UNAVAILABLE");
      answer(res, await work({ store: this.#store, actor: session.ctx }));
    } catch (error) {
      const refused = flow.refusalOf(error);
      if (!refused) throw error;
      const { code, extra } = refused;
      sendProblem(res, code, extra, code === "STORE_UNAVAILABLE" ? { "retry-after": "5" } : {});
    }
  }
  async #show(call: Call, work: Work<object>): Promise<void> {
    await this.#run(call, async (desk) => {
      const body = await work(desk);
      return { status: 200, body, replayed: false };
    });
  }

  @Post("dramas/:id/uploads")
  async start(@Param("id") id: string, @Req() req: Request, @Res() res: Response): Promise<void> {
    const key = req.headers["idempotency-key"];
    await this.#run({ res, id }, async (desk) =>
      flow.start(desk, id, { key, files: valid(UploadStartInput, req.body).files }),
    );
  }

  @Get("uploads/:id")
  async read(@Param("id") id: string, @Res() res: Response): Promise<void> {
    await this.#show({ res, id }, (desk) => flow.read(desk, id));
  }

  @Post("uploads/:id/parts")
  async parts(@Param("id") id: string, @Body() body: unknown, @Res() res: Response): Promise<void> {
    await this.#show({ res, id, live: strict }, async (desk) =>
      flow.grant(desk, id, valid(UploadPartsInput, body).parts),
    );
  }

  @Post("uploads/:id/finish")
  async finish(@Param("id") id: string, @Res() res: Response): Promise<void> {
    await this.#show({ res, id, live: strict }, (desk) => flow.finish(desk, id));
  }

  @Delete("uploads/:id")
  async cancel(@Param("id") id: string, @Res() res: Response): Promise<void> {
    await this.#show({ res, id, live: strict }, (desk) => flow.cancel(desk, id));
  }
}
