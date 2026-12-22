// Who is staff (VD-721): an admin invites, the person sets their own password, two admins give a role, any other admin ends it.
import { Controller, Delete, Get, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import {
  StaffEnrolInput,
  StaffInviteInput,
  StaffLoginInput,
  StaffRoleInput,
} from "@tribe/validators";
import { sendProblem } from "../../problem";
import { bodyOf, idParam } from "./kit";
import { allRows, asMember, asStaff, atDesk, deskOf, oneRow } from "./staff";
import { enrol } from "./staff-enrol";
import { invitation, login } from "./staff-login";

@Controller("api/v1")
export class StaffController {
  @Post("staff/login") async login(@Req() req: Request, @Res() res: Response): Promise<void> {
    const input = bodyOf(StaffLoginInput, req, res);
    if (input === null) return;
    const token = await login(input);
    if (token === null) sendProblem(res, "NOT_AUTHENTICATED");
    else res.status(200).json({ token });
  }

  @Post("staff/logout") async logout(@Res() res: Response): Promise<void> {
    const desk = await deskOf(res);
    if (desk !== null) await atDesk(desk, (c) => c.query("select app.staff_out()"));
    res.status(200).json({ ended: true });
  }

  @Post("me/staff") async enrol(@Req() req: Request, @Res() res: Response): Promise<void> {
    const input = bodyOf(StaffEnrolInput, req, res);
    if (input !== null) await asMember(res, enrol(input), 201);
  }

  @Post("staff/members") async invite(@Req() req: Request, @Res() res: Response): Promise<void> {
    const input = bodyOf(StaffInviteInput, req, res);
    if (input === null) return;
    const [invite, hash] = invitation();
    const sql = "select $4::text as invite from app.staff_invite($1, $2, $3)";
    const args = [input.accountId, input.name, hash, invite];
    await asStaff(res, "inviteStaff", oneRow(sql, args));
  }

  @Delete("staff/members/:id/sessions") async endSessions(
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    await this.step(req, res, ["endStaffSessions", "select app.staff_end_sessions($1) as done"]);
  }

  @Get("staff/roles") async roles(@Res() res: Response): Promise<void> {
    await asStaff(res, "listStaffRoles", allRows("select * from app.role_list()"));
  }

  @Post("staff/roles") async ask(@Req() req: Request, @Res() res: Response): Promise<void> {
    const input = bodyOf(StaffRoleInput, req, res);
    if (input === null) return;
    const args = [input.accountId, input.role, input.days];
    await asStaff(res, "askStaffRole", oneRow("select app.role_ask($1, $2, $3) as id", args));
  }

  @Post("staff/roles/:id/approve") async give(
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    await this.step(req, res, ["giveStaffRole", "select app.role_change($1, true) as done"]);
  }

  @Delete("staff/roles/:id") async end(@Req() req: Request, @Res() res: Response): Promise<void> {
    await this.step(req, res, ["endStaffRole", "select app.role_change($1, false) as done"]);
  }

  private async step(
    req: Request,
    res: Response,
    [act, sql]: [Parameters<typeof asStaff>[1], string],
  ): Promise<void> {
    const id = String(req.params.id);
    if (idParam(id, res)) await asStaff(res, act, oneRow(sql, [id]));
  }
}
