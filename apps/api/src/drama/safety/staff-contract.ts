// The contract lines of the staff login and roles.
import {
  StaffEnrolInput,
  StaffInviteInput,
  StaffLoginInput,
  StaffRoleInput,
} from "@tribe/validators";
import type { Operation } from "../shared";
import { listOf, obj, operation, text, whole, yes } from "./kit";

const maybe = { type: ["string", "null"] };
const DONE = obj({ done: yes });
const ROLE = obj({
  id: text,
  accountId: text,
  name: text,
  role: text,
  days: whole,
  startsAt: maybe,
  endsAt: maybe,
});
export const staffOperations: readonly Operation[] = [
  operation({
    route: "post /api/v1/staff/login",
    id: "staffLogin",
    summary: "Staff: name, password and a code from the authenticator app; 12 hours at most",
    input: StaffLoginInput,
    output: obj({ token: text }),
    refuses: ["VALIDATION_FAILED", "NOT_AUTHENTICATED"],
  }),
  operation({
    route: "post /api/v1/staff/logout",
    id: "staffLogout",
    summary: "Staff: end this session",
    output: obj({ ended: yes }),
    refuses: [],
  }),
  operation({
    route: "post /api/v1/me/staff",
    id: "enrolStaff",
    summary: "The invited person sets a password and gets the authenticator secret, once",
    input: StaffEnrolInput,
    status: 201,
    output: obj({ name: text, otpauth: text }),
    refuses: ["VALIDATION_FAILED", "NOT_FOUND"],
  }),
  operation({
    route: "post /api/v1/staff/members",
    id: "inviteStaff",
    summary: "Admins: an invitation that one person can use once within 24 hours",
    input: StaffInviteInput,
    status: 201,
    output: obj({ invite: text }),
    refuses: ["VALIDATION_FAILED", "FORBIDDEN", "NOT_FOUND", "MOVE_REFUSED"],
  }),
  operation({
    route: "delete /api/v1/staff/members/{id}/sessions",
    id: "endStaffSessions",
    summary: "Admins: end every staff session of one person",
    output: DONE,
    refuses: ["FORBIDDEN", "NOT_FOUND"],
  }),
  operation({
    route: "get /api/v1/staff/roles",
    id: "listStaffRoles",
    summary: "Admins: roles that are asked for or live",
    output: listOf(ROLE),
    refuses: ["FORBIDDEN"],
  }),
  operation({
    route: "post /api/v1/staff/roles",
    id: "askStaffRole",
    summary: "Admins: ask for a role of 90 days at most for somebody else",
    input: StaffRoleInput,
    status: 201,
    output: obj({ id: text }),
    refuses: ["VALIDATION_FAILED", "FORBIDDEN", "NOT_FOUND"],
  }),
  operation({
    route: "post /api/v1/staff/roles/{id}/approve",
    id: "giveStaffRole",
    summary: "Admins: a second admin gives the role that another one asked for",
    output: DONE,
    refuses: ["FORBIDDEN", "NOT_FOUND", "MOVE_REFUSED"],
  }),
  operation({
    route: "delete /api/v1/staff/roles/{id}",
    id: "endStaffRole",
    summary: "Admins: end somebody else's role; the next call is refused",
    output: DONE,
    refuses: ["FORBIDDEN", "NOT_FOUND", "MOVE_REFUSED"],
  }),
];
