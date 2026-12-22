// VD-419 (plan 07): the words of the day in one language, one shared answer for everyone. The worker counted and chose them;
// this read leaves out a word that staff took out or that has fewer than three dramas left behind it.
import { Controller, Get, Req, Res } from "@nestjs/common";
import { TrendingQuery, validate } from "@tribe/validators";
import type { Request, Response } from "express";
import { db } from "../../db";
import { sendProblem } from "../../problem";
import { coverPlay } from "../playback/play";
import { Page, publicJson } from "../edge";

const SHOWN = 10;
const TRENDING = `
  select l.made_at, (
    select coalesce(json_agg(json_build_object('text', x ->> 'text', 'rising', x -> 'rising', 'about', live.ids, 'cover', (
        select json_build_object('package', m.package, 'manifest', m.manifest) from app.dramas d join app.media_assets m on m.id = d.cover_id
        where d.id = live.ids[1])) order by n), '[]')
    from jsonb_array_elements(l.lines) with ordinality as line (x, n)
    cross join lateral (select array(select e.id from jsonb_array_elements_text(x -> 'about') with ordinality as spot (id, place)
      join app.eligible_dramas e on e.id = spot.id::uuid and e.rating <> 'UA16' order by place limit 3) as ids) live
    where cardinality(live.ids) = 3 and not app.word_is_out(x ->> 'word')) as words
  from app.word_lists l where l.kind = 'trending' and l.language = $1`;
interface Word {
  text: string;
  rising: boolean;
  about: string[];
  cover: { package: string; manifest: unknown };
}
interface List {
  made_at: Date | null;
  words: Word[];
}

async function trending(language: string): Promise<Page> {
  const { rows } = await db().query<List>(TRENDING, [language]);
  const { made_at, words } = rows[0] ?? { made_at: null, words: [] };
  const shown = words.slice(0, SHOWN);
  const told = shown.map(({ text, rising, about: [first = ""], cover }) => ({
    text,
    rising,
    cover: { manifest: cover.manifest, play: coverPlay(first, cover.package, null) }, // no UA16 drama is in the list
  }));
  return new Page({ made_at, words: told }, { about: shown.flatMap((word) => word.about) });
}

@Controller("api/v1/public")
export class TrendingController {
  @Get("trending-words")
  async page(@Req() req: Request, @Res() res: Response): Promise<void> {
    const asked = validate(TrendingQuery, req.query);
    if (!asked.ok) {
      sendProblem(res, "VALIDATION_FAILED", { issues: asked.issues });
      return;
    }
    const { language } = asked.value;
    await publicJson(req, res, `trending:${language}`, "search", () => trending(language));
  }
}
