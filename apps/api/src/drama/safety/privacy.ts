// VD-718.08: the privacy notice in 23 languages. A language that is missing, or that a lawyer and a native reader have not both
// signed, is read in English, with one line that says so.
import { Controller, Get, Param, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import {
  NOTICE_LANGUAGES,
  type NoticeLanguage,
  NoticeInput,
  SignatureInput,
  isNoticeLanguage,
} from "@tribe/validators";
import { db } from "../../db";
import { missing, publicJson } from "../edge";
import { bodyOf } from "./kit";
import { asStaff, oneRow } from "./staff";

interface Slot {
  locale: NoticeLanguage;
  edition: number | null;
  digest: string | null;
  lawyer: string | null;
  reader: string | null;
}
const SLOTS = "select locale, edition, digest, lawyer, reader from app.notice_slots()";
const TEXT = `select locale, edition, digest, body, published_at as "publishedAt", lawyer, reader from app.notice_slots()
  where locale in ($1, 'en') and body is not null`;
const isReady = ({ lawyer, reader }: Slot): boolean => lawyer !== null && reader !== null;

async function slots(): Promise<object> {
  const { rows } = await db().query<Slot>(SLOTS);
  return { items: rows.map((slot) => ({ ...slot, name: NOTICE_LANGUAGES[slot.locale][1] })) };
}

const UNCHECKED = "A lawyer has not checked this English text yet.";
function lineFor(asked: NoticeLanguage, shown: Slot): string | null {
  const unchecked = isReady(shown) ? [] : [UNCHECKED];
  if (asked === shown.locale) return unchecked[0] ?? null;
  if (asked === "hi") return "यह सूचना अभी हिंदी में तैयार नहीं है। आप इसे अंग्रेज़ी में पढ़ रहे हैं।";
  const [name] = NOTICE_LANGUAGES[asked];
  const instead = `This notice is not ready in ${name} yet. You are reading it in English.`;
  return [instead, ...unchecked].join(" ");
}
async function notice(asked: NoticeLanguage): Promise<object | null> {
  const { rows } = await db().query<Slot>(TEXT, [asked]);
  const own = rows.find((slot) => slot.locale === asked && isReady(slot));
  const shown = own ?? rows.find((slot) => slot.locale === "en");
  return shown === undefined ? null : { ...shown, line: lineFor(asked, shown) };
}

@Controller("api/v1")
export class PrivacyController {
  @Get("public/privacy") async list(@Req() req: Request, @Res() res: Response): Promise<void> {
    await publicJson(req, res, "privacy", "texts", slots);
  }

  @Get("public/privacy/:locale") async read(
    @Param("locale") locale: string,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    if (isNoticeLanguage(locale))
      await publicJson(req, res, `privacy ${locale}`, "texts", () => notice(locale));
    else missing(res);
  }

  @Post("staff/rules/languages") async add(
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    const input = bodyOf(NoticeInput, req, res);
    if (input === null) return;
    const sql = "select app.notice_add($1, $2, $3) as digest";
    await asStaff(res, "publishRules", oneRow(sql, [input.edition, input.locale, input.body]));
  }

  @Post("staff/rules/signatures") async sign(
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    const input = bodyOf(SignatureInput, req, res);
    if (input === null) return;
    const { digest, role, name, signedOn } = input;
    const sql = "select app.text_sign($1, $2, $3, $4) as signed";
    await asStaff(res, "publishRules", oneRow(sql, [digest, role, name, signedOn]));
  }
}
