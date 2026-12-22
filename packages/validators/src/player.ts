// What a viewer chose about his player, kept with the account (plan 07, VD-809.05). Strict, like FeedQuery.
import { z } from "zod";

export const PlayerInput = z.strictObject({
  autoplay: z.boolean(),
  chosen_at: z.iso.datetime({ offset: true }),
});
