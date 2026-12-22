// What a phone says at a sign-in (plan 07, VD-506). The watch records are checked by hand, where the API takes them in.
import { z } from "zod";

const time = z.int().min(0);
/** The phone's clock when it sends the call, and my list as the guest kept it: the top first, each with the time of its tap. */
export const JoinInput = z.object({
  sent: time,
  list: z.array(z.object({ drama: z.uuid().toLowerCase(), at: time })).max(500),
});
