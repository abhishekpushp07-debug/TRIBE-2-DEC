// The contract of what a creator sees and chooses for the end of a drama (VD-609), and of his live numbers (VD-615).
import { Shown } from "../catalogue/contract-public";
import { int, list, object, operation, orNull, str, time } from "../catalogue/operation";

const NOT_THERE = ["NOT_FOUND"] as const;
const DRAMA = "/api/v1/studio/dramas/{id}";
const Words = object({ en: str, hi: str });

const endCard = [
  operation("get", `${DRAMA}/next`, {
    id: "listNextDramas",
    summary:
      "The channel's dramas that can follow this one, newest first, 30 to a page. The choice is saved with editDrama under this revision",
    after: str,
    ok: object({
      next_drama_id: orNull(str),
      revision: int,
      dramas: list(object({ id: str, title: str, rating: str, cover: orNull(Shown) })),
      next: orNull(str),
    }),
    refuses: NOT_THERE,
  }),
  operation("get", `${DRAMA}/end-card`, {
    id: "getEndCardNumbers",
    summary:
      "How often the end card was seen and tapped in the last 28 days, and the plays that came of it",
    ok: object({
      shown: int,
      tapped: int,
      plays: int,
      next: list(object({ id: str, title: str, plays: int })),
    }),
    refuses: NOT_THERE,
  }),
];

const Bars = {
  ...list(orNull(int)),
  description:
    "Oldest first. Null: fewer than 10 viewers, or not out yet. 0 only when nobody at all watched",
};
const Span = object({
  from: time,
  state: {
    type: "string",
    enum: ["told", "few", "quiet"],
    description:
      "few: fewer than 10 viewers; quiet: nobody at all. Then the note says so, and the total is 0",
  },
  views: Bars,
  watched_ms: Bars,
  total: object({ views: int, watched_ms: int }),
  best: list(
    object({
      drama_id: str,
      title: str,
      episode_id: str,
      number: int,
      views: int,
      watched_ms: int,
    }),
  ),
  note: { ...orNull(Words), description: "What to show in the place of the bars and of the list" },
});
const LivePage = object({
  ends_at: {
    ...time,
    description: "What had arrived before this minute is counted, and nothing after it",
  },
  state: {
    type: "string",
    enum: ["counted", "late", "waiting"],
    description:
      "late: counting is more than 5 minutes behind, and the last good numbers are shown; waiting: not out, or just out and not counted yet",
  },
  line: { ...Words, description: "What stands over the numbers" },
  minutes: { ...Span, description: "The 60 minutes before ends_at" },
  hours: { ...Span, description: "48 hours of India, the running one last" },
  releases: list(object({ at: time, drama_id: str, title: str, from: int, to: int })),
  followers: object({ count: int, as_of: orNull(time) }),
  days: {
    ...list(
      object({ day: str, views: int, watched_ms: int, live_views: int, note: orNull(Words) }),
    ),
    description:
      "Today and the two days before; the note says why a day has changed since it was live",
  },
});
const live = operation("get", "/api/v1/studio/channels/{id}/live", {
  id: "getLiveNumbers",
  summary:
    "Views and watch time of the last 60 minutes and 48 hours. An episode is named with its drama",
  ok: LivePage,
  refuses: NOT_THERE,
});
const scope = (name: string) => ({ name, in: "query", required: false, schema: str });

export const LIVE = [
  ...endCard,
  { ...live, parameters: [...(live.parameters ?? []), scope("drama"), scope("episode")] },
];
