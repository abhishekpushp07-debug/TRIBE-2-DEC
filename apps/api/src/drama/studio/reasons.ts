// VD-601: the one line under a drama that is not live. The database brings the facts (home-sql.ts); which of them comes first
// is decided here: what the creator can mend, in the order of the release check, before any wait for us or for the clock.
import { MENDS, type Mend, OPEN_LANGUAGES, WAITS, type Wait } from "@tribe/policy";

type Nullable<T> = T | null;
/** One of the first five places, or the cover (no number), without a finished file. state null: nothing was sent. */
export interface File {
  number: Nullable<number>;
  state: Nullable<"uploading" | "queued" | "processing" | "review" | "rejected" | "failed">;
  reason: Nullable<string>;
  percent: Nullable<number>;
  seconds_left: Nullable<number>;
}
export interface Shut {
  state: "draft" | "scheduled" | "published" | "hidden" | "removed";
  held: boolean;
  language: string;
  genres: string[];
  rating: Nullable<string>;
  descriptors: string[];
  ai_made: Nullable<boolean>;
  rights: boolean;
  files: File[];
  /** Until the planned release; below zero it is past. */
  seconds_left: Nullable<number>;
}
/** What holds for all dramas of the channel: rules to accept, and the seconds a pause still lasts. */
export interface Standing {
  rules: boolean;
  paused: Nullable<number>;
}
export interface Reason {
  code: Mend | Wait;
  wait: boolean;
  /** Where the creator mends it; null for a wait. */
  field: Nullable<string>;
  episode: Nullable<number>;
  /** The file's own reason. */
  detail: Nullable<string>;
  percent: Nullable<number>;
  seconds_left: Nullable<number>;
}
type More = Partial<Omit<Reason, "code" | "wait" | "field">>;
const NONE = { episode: null, detail: null, percent: null, seconds_left: null };
const mend = (code: Mend, more: More = {}): Reason => ({
  code,
  wait: false,
  field: MENDS[code],
  ...NONE,
  ...more,
});
const wait = (code: Wait, more: More = {}): Reason => ({
  code,
  wait: true,
  field: null,
  ...NONE,
  ...more,
});

function refused(reason: string): Mend {
  if (reason === "SAFETY_REJECTED") return "VIDEO_REFUSED";
  if (reason === "TOO_LONG" || reason === "TOO_SHORT") return "VIDEO_LENGTH";
  return /SOUND|SILENT|QUIET/u.test(reason) ? "VIDEO_SOUND" : "VIDEO_FORMAT";
}
function ofVideo({ number: episode, state, reason: detail, percent, seconds_left }: File): Reason {
  switch (state) {
    case null:
      return mend("FREE_FIVE_MISSING", { episode });
    case "uploading":
      return mend("UPLOAD_UNFINISHED", { episode });
    case "failed":
      return mend("CONVERSION_FAILED", { episode, detail });
    case "rejected":
      return mend(refused(detail ?? ""), { episode, detail });
    case "review":
      return wait("WAITING_FOR_CHECK", { episode, percent, seconds_left });
    case "queued":
    case "processing":
      return wait("CONVERTING", { episode, percent });
  }
}
function ofFile(file: File): Reason {
  const found = ofVideo(file);
  const cover = file.number === null && !found.wait;
  return cover ? mend("COVER_MISSING", { detail: file.reason }) : found;
}

const LATE_S = -600; // ruling 34: ten minutes late still goes out by itself
const missed = (d: Shut) => d.state === "scheduled" && (d.seconds_left ?? 0) < LATE_S;
const unexplained = ({ rating, descriptors }: Shut) =>
  rating !== null && rating !== "U" && descriptors.length === 0;
/** What the drama itself can lack: dramas_details_check, then the guards of a release (0020 to 0038). */
const LACKS: readonly (readonly [Mend, (d: Shut, at: Standing) => boolean])[] = [
  ["LANGUAGE_NOT_OPEN", (d) => !OPEN_LANGUAGES.includes(d.language)],
  ["GENRE_MISSING", (d) => d.genres.length === 0],
  ["RATING_MISSING", (d) => d.rating === null],
  ["RATING_REASON_MISSING", unexplained],
  ["AI_ANSWER_MISSING", (d) => d.ai_made === null],
  ["RIGHTS_MISSING", (d) => !d.rights],
  ["RULES_NOT_ACCEPTED", (_, at) => at.rules],
  // In a pause no release is taken, so none is asked for.
  ["MISSED_TIME", (d, at) => at.paused === null && missed(d)],
  ["HIDDEN", (d, at) => at.paused === null && d.state === "hidden"],
];
const waits = (d: Shut, { paused }: Standing): Reason[] => [
  ...(d.held ? [wait("HELD")] : []),
  ...(paused === null ? [] : [wait("PAUSED", { seconds_left: paused })]),
];

const ORDER: readonly string[] = [...Object.keys(MENDS), ...WAITS];
const place = ({ code, episode }: Reason) => ORDER.indexOf(code) * 1000 + (episode ?? 0);
/** The first open item of a drama that is not live. */
export function reasonOf(d: Shut, at: Standing): Reason {
  if (d.state === "removed") return mend("REMOVED");
  if (d.state === "published") return wait("HELD"); // it is out again when we lift the hold
  const lacks = LACKS.filter(([, open]) => open(d, at)).map(([code]) => mend(code));
  const items = [...d.files.map(ofFile), ...lacks, ...waits(d, at)];
  const [first] = items.toSorted((a, b) => place(a) - place(b));
  if (first) return first;
  const { state, seconds_left } = d;
  return state === "scheduled" ? wait("SCHEDULED", { seconds_left }) : mend("NOT_RELEASED");
}
