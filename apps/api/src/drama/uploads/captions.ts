// VD-217. The doors of a drama's captions. A file comes as it is, in the body; a mend comes as JSON.
import { Controller, Delete, Get, Patch, Put, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import * as captions from "@tribe/validators";
import { db, withActor } from "../../db";
import { expected, input, pathId, Refused, signed } from "../catalogue/reply";
import { bytesOf, lettersOf } from "./captions-file";
import { lengthOf, type Place, trackOf, tracksOf, versionOf } from "./captions-rows";
import { type Change, save } from "./captions-save";

type Work = Parameters<typeof signed>[1];
/** A signed-in call. A fault of the file or of a mended line becomes its answer. */
const answered = (res: Response, work: Work): Promise<void> =>
  signed(res, async (me) => {
    try {
      await work(me);
    } catch (error) {
      if (!(error instanceof captions.BrokenCaptions)) throw error;
      throw new Refused("CAPTIONS_BROKEN", { ...error.fault });
    }
  });

const invalid = (path: string): Refused =>
  new Refused("VALIDATION_FAILED", { issues: [{ path, code: "invalid" }] });
function placeOf(req: Request): Place {
  const { language } = req.params;
  if (typeof language !== "string" || !captions.LANGUAGES.includes(language))
    throw invalid("language");
  return { drama: pathId(req), episode: pathId(req, "episode"), language };
}
function versionAsked({ query: { version } }: Request): number | null {
  if (version === undefined) return null;
  if (typeof version === "string" && /^[1-9]\d{0,8}$/u.test(version)) return Number(version);
  throw invalid("version");
}

type Lines = captions.CaptionLine[];
/** Asks before Tamil letters are saved as Hindi; the creator's yes is `sure=1`. */
function refuseDoubt(lines: Lines, language: string): void {
  const words = lines.map(({ text }) => captions.captionWords(text)).join("\n");
  const fits = captions.languageDoubt(words, language);
  if (fits) throw new Refused("LANGUAGE_DOUBT", { fits });
}

const TRACK = ":id/episodes/:episode/captions/:language";
@Controller("api/v1/dramas")
export class CaptionsController {
  @Get(":id/captions")
  async list(@Req() req: Request, @Res() res: Response): Promise<void> {
    await answered(res, async (me) => {
      const drama = pathId(req);
      res.json({ tracks: await withActor(db(), me.ctx, (c) => tracksOf(c, drama)) });
    });
  }

  @Get(TRACK)
  async read(@Req() req: Request, @Res() res: Response): Promise<void> {
    await answered(res, async (me) => {
      const [place, version] = [placeOf(req), versionAsked(req)];
      const track = await withActor(db(), me.ctx, (c) => trackOf(c, place, version));
      res.json({ language: place.language, ...track });
    });
  }

  @Put(TRACK)
  async put(@Req() req: Request, @Res() res: Response): Promise<void> {
    await answered(res, async (me) => {
      const place = placeOf(req);
      const read = req.headers["if-match"] === undefined ? null : expected(req);
      const end = await withActor(db(), me.ctx, (c) => lengthOf(c, place)); // before a stranger's file is read
      const lines = captions.readCaptions(lettersOf(await bytesOf(req)), end);
      if (req.query.sure !== "1") refuseDoubt(lines, place.language);
      await this.#save(res, me, { place, read, make: () => lines });
    });
  }

  @Patch(TRACK)
  async mend(@Req() req: Request, @Res() res: Response): Promise<void> {
    await answered(res, async (me) => {
      const place = placeOf(req);
      const mend = input(captions.CaptionMend, req);
      const make: Change["make"] = async (now, c) => {
        if ("lines" in mend) return captions.mendCaptions(now, mend.lines);
        const older = await versionOf(c, place, mend.version);
        if (!older?.lines) throw new Refused("NOT_FOUND");
        return older.lines;
      };
      await this.#save(res, me, { place, read: expected(req), make });
    });
  }

  @Delete(TRACK)
  async remove(@Req() req: Request, @Res() res: Response): Promise<void> {
    await answered(res, async (me) => {
      await this.#save(res, me, { place: placeOf(req), read: expected(req), make: () => null });
    });
  }

  async #save(
    res: Response,
    me: Parameters<Work>[0],
    { place, ...change }: Change & { place: Place },
  ): Promise<void> {
    const saved = await withActor(db(), me.ctx, (c) => save(c, place, change));
    const { version, state, held_lines, begins } = saved;
    res.status(begins ? 201 : 200).json({ language: place.language, version, state, held_lines });
  }
}
