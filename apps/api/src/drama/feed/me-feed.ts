// VD-405, VD-424 (plan 07): the personal part of the feed: one small answer of numbers that point into the shared lists. When
// the order cannot be made in time the viewer gets trending in his language, named without a look at the database.
import { Controller, Get, Req, Res } from "@nestjs/common";
import { OwnFeedQuery, validate } from "@tribe/validators";
import type { Request, Response } from "express";
import type { Session } from "../../session";
import { Refused, signed } from "../catalogue/reply";
import { counted } from "./fallback-share";
import { order } from "./order";
import { Shared, readTaste } from "./taste";

const BUDGET_MS = 60;
const ranked = counted(BUDGET_MS);
const shared = new Shared();

interface Answer {
  readonly fallback: boolean;
  readonly lists: readonly object[];
  readonly places: readonly number[];
}
/** The newest version, whichever that is; the phone finds its end itself. */
const plain = (language: string, filled = false): Answer => ({
  fallback: true,
  lists: [{ list: "trending", language, genre: null, version: null, because: null, filled }],
  places: Array.from({ length: 100 }, (_, i) => i),
});

async function personal(me: Session, asked: string): Promise<Answer> {
  const taste = await readTaste(me, BUDGET_MS);
  // What he chose, in his own order; without a choice the language of the screen.
  const languages = taste.languages.length > 0 ? taste.languages : [asked];
  const { lists, places } = order(await Promise.all(languages.map((l) => shared.get(l))), taste);
  if (places.length === 0) return plain(asked, !languages.includes(asked));
  return {
    fallback: false,
    lists: lists.map(({ language, genre, version, filled }) => ({
      list: "feed",
      language,
      genre: genre === "" ? null : genre,
      version,
      because: taste.because.get(genre) ?? null,
      filled,
    })),
    places,
  };
}
@Controller("api/v1/me/feed")
export class MyFeedController {
  @Get()
  async read(@Req() req: Request, @Res() res: Response): Promise<void> {
    await signed(res, async (me) => {
      const asked = validate(OwnFeedQuery, req.query);
      if (!asked.ok) throw new Refused("VALIDATION_FAILED", { issues: asked.issues });
      const { language } = asked.value;
      const answer = await ranked(
        () => personal(me, language),
        () => plain(language),
      );
      res.status(200).json(answer);
    });
  }
}
