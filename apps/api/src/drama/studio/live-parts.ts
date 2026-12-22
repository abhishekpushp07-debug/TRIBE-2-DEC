// VD-615 (plan 07): what the live page says in words. The web page and the phone show these lines as they stand here, so that a
// creator reads the same sentence everywhere.
export interface Words {
  readonly en: string;
  readonly hi: string;
}

const clock = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Asia/Kolkata",
});
const LATE = 5 * 60_000;

interface Moment {
  /** The minute up to which is counted. */
  ends: Date;
  now: Date;
  /** When what is asked for came out. */
  since: Date | null;
}
/** waiting: nothing of it can be counted yet; late: counting stands still, and the last good numbers are shown. */
export type State = "counted" | "late" | "waiting";
export function lineOf({ ends, now, since }: Moment): { state: State; line: Words } {
  if (since === null)
    return { state: "waiting", line: { en: "Not released yet.", hi: "अभी रिलीज़ नहीं हुआ है।" } };
  const time = clock.format(ends);
  if (now.getTime() - ends.getTime() > LATE)
    return {
      state: "late",
      line: {
        en: `The numbers are late. They are complete up to ${time}.`,
        hi: `आँकड़े देर से आ रहे हैं। ${time} बजे तक के आँकड़े पूरे हैं।`,
      },
    };
  if (since >= ends)
    return {
      state: "waiting",
      line: {
        en: "Just released. The first numbers come within 5 minutes.",
        hi: "अभी रिलीज़ हुआ है। पहले आँकड़े 5 मिनट के अंदर आएँगे।",
      },
    };
  return {
    state: "counted",
    line: { en: `Numbers up to ${time}.`, hi: `${time} बजे तक के आँकड़े।` },
  };
}

/** quiet: nobody at all watched; few: fewer than ten people did. */
export type Told = "told" | "few" | "quiet";
const FEW: Words = {
  en: "Fewer than 10 viewers. So that nobody can be made out, their views stand only in the total of the day.",
  hi: "10 से कम दर्शक। किसी एक दर्शक की पहचान न हो, इसलिए उनके व्यू सिर्फ़ दिन के कुल में दिखते हैं।",
};
/** What stands in the place of the bars and of the list. */
export const NOTES: Readonly<Record<"minutes" | "hours", Record<Told, Words | null>>> = {
  minutes: {
    told: null,
    few: FEW,
    quiet: { en: "No views in the last 60 minutes.", hi: "पिछले 60 मिनट में कोई व्यू नहीं।" },
  },
  hours: {
    told: null,
    few: FEW,
    quiet: { en: "No views in the last 48 hours.", hi: "पिछले 48 घंटे में कोई व्यू नहीं।" },
  },
};

/** Why a day says another number now than while it was live. */
export function dayNote(day: { views: number; live_views: number }): Words | null {
  const more = day.views - day.live_views;
  if (more > 0)
    return {
      en: `Views that came in later, from phones that had been offline: ${more}.`,
      hi: `बाद में आए व्यू, उन फ़ोन से जो ऑफ़लाइन थे: ${more}।`,
    };
  if (more < 0)
    return {
      en: `Views removed by the check for real views: ${-more}.`,
      hi: `असली व्यू की जाँच में हटाए गए व्यू: ${-more}।`,
    };
  return null;
}
