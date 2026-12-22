// The parts that the notices are made of (VD-706), in English and in Hindi: the thing, the reason, the place and the days.
// In Hindi a thing always stands before a postposition (को, पर, से), so its form is the oblique one.
import { actsOf, partOf } from "./notice-parts";

export type Language = "en" | "hi";
export type Both<T> = Record<Language, T>;
export const both = (en: string, hi: string): Both<string> => ({ en, hi });

export const RULES: Readonly<Record<string, Both<string>>> = {
  nudity: both("nudity or sexual content", "नग्नता या यौन सामग्री"),
  violence: both("violence", "हिंसा"),
  hate: both("hate against a group of people", "किसी समुदाय के प्रति नफ़रत"),
  harassment: both("harassment", "उत्पीड़न"),
  privacy: both("private details of a person", "किसी की निजी जानकारी"),
  copyright: both("somebody else's work", "किसी और की रचना"),
  unlabelled_ai: both("AI-made content without its label", "बिना लेबल के AI से बनी सामग्री"),
  spam: both("spam", "स्पैम"),
  age_rating: both("a wrong age rating", "ग़लत आयु रेटिंग"),
  intimate_image: both("a private picture of a person", "किसी व्यक्ति की निजी तस्वीर"),
  impersonation: both("pretending to be somebody else", "किसी और का रूप धरना"),
  court_order: both("an order by a court or the government", "अदालत या सरकार का आदेश"),
  channel_end: both("three strikes within 90 days", "90 दिनों में तीन स्ट्राइक"),
  safety_review: both("our safety check", "हमारी सुरक्षा जाँच"),
};
const OTHER = both("our community rules", "हमारे समुदाय के नियम");
export const THINGS: Readonly<Record<string, Both<string>>> = {
  drama: both("your drama", "आपके ड्रामा"),
  episode: both("your episode", "आपके एपिसोड"),
  channel: both("your channel", "आपके चैनल"),
  comment: both("your comment", "आपकी टिप्पणी"),
};
const ACCOUNT = both("your account", "आपके खाते");

const LEVELS = { warning: both("warning", "चेतावनी"), strike: both("strike", "स्ट्राइक") };

export interface About {
  rule: string;
  targetKind: string;
  /** The title and the number are null when the notice is about neither, or when the drama is gone. */
  drama: string | null;
  episode: number | null;
  second: number | null;
  /** How many things the act met; the first of them is named. */
  count: number;
  createdAt: Date;
  /** The end of a pause, or the last day for the committee. */
  until: Date | null;
  appealUntil: Date | null;
  /** The new age rating, the part that went when not all did, or the acts that a pause stops. */
  detail: string | null;
  /** The rule of what still hides a thing whose restriction ended, or creator: their own wish. */
  left: string | null;
  /** Whether the strike it tells of is a warning or a strike. */
  level: keyof typeof LEVELS | null;
}
function oneThing({ targetKind, drama, episode }: About, language: Language): string {
  const thing = (THINGS[targetKind] ?? ACCOUNT)[language];
  if (drama === null) return thing;
  if (targetKind === "drama") return `${thing} “${drama}”`;
  if (targetKind !== "episode" || episode === null) return thing;
  const number = String(episode);
  return language === "en" ? `episode ${number} of “${drama}”` : `“${drama}” के एपिसोड ${number}`;
}
function thing(n: About, language: Language): string {
  const it = partOf(oneThing(n, language), n.detail, language);
  if (n.count === 1) return it;
  const more = String(n.count - 1);
  return it + (language === "en" ? ` and ${more} more` : ` और ${more} अन्य`);
}

const clock = (second: number): string =>
  `${String(Math.floor(second / 60))}:${String(second % 60).padStart(2, "0")}`;
/** Where in the video it was seen; the episode is not said twice. */
function place({ targetKind, episode, second }: About, language: Language): string {
  const parts: string[] = [];
  if (episode !== null && targetKind !== "episode") {
    const number = String(episode);
    parts.push(language === "en" ? `in episode ${number}` : `एपिसोड ${number} में`);
  }
  if (second !== null)
    parts.push(language === "en" ? `at ${clock(second)}` : `${clock(second)} पर`);
  return parts.join(" ");
}
function reason(n: About, language: Language): string {
  const [why, where] = [(RULES[n.rule] ?? OTHER)[language], place(n, language)];
  return where === "" ? why : `${why}, ${where}`;
}

const levelOf = ({ level }: About, language: Language): string =>
  LEVELS[level ?? "strike"][language];
const OWN_WISH = both(
  "You took it back yourself, so it stays off.",
  "आपने इसे ख़ुद हटाया था, इसलिए यह हटा हुआ ही रहेगा।",
);
const NOTHING = both("Nothing else stands against it.", "अब इस पर और कोई रोक नहीं है।");
/** What a lift leaves: nothing, another restriction by its rule, or the creator's own wish. A strike may have gone with it. */
function rest(n: About, language: Language): string {
  const rule = RULES[n.left ?? ""] ?? OTHER;
  const another = both(
    `Another one still stands: ${rule.en}. Nobody can see it until that one has ended too.`,
    `एक और रोक अभी बाक़ी है: ${rule.hi}। जब तक वह भी नहीं हटती, यह किसी को नहीं दिखेगा।`,
  );
  const own = n.left === "creator" ? OWN_WISH : another;
  const now = (n.left === null ? NOTHING : own)[language];
  const gone = both(
    `The ${levelOf(n, "en")} that came with it is gone too.`,
    `इसके साथ मिली ${levelOf(n, "hi")} भी हट गई है।`,
  );
  return n.level === null ? now : `${now} ${gone[language]}`;
}

const DAYS = both("en-IN", "hi-IN");
const dayOf = (at: Date, language: Language): string =>
  new Intl.DateTimeFormat(DAYS[language], { dateStyle: "long", timeZone: "Asia/Kolkata" }).format(
    at,
  );

/** The Grievance Appellate Committee of the IT Rules: 30 days from our answer. */
export const COMMITTEE = "https://gac.gov.in";
export const ON = both(
  "If you do not agree, you can go to the government's Grievance Appellate Committee until {until}: {link}",
  "अगर आप सहमत नहीं हैं, तो {until} तक सरकार की शिकायत अपील समिति (Grievance Appellate Committee) के पास जा सकते हैं: {link}",
);
/** What a text may name. {day} the day of the act, {it} the thing, {why} the rule and the place, {last} the last day of an appeal. */
export function wordsOf(n: About, language: Language): Record<string, string> {
  const day = (at: Date | null) => (at === null ? "" : dayOf(at, language));
  return {
    day: day(n.createdAt),
    it: thing(n, language),
    why: reason(n, language),
    until: day(n.until),
    new: n.detail ?? "",
    acts: actsOf(n.detail, language),
    last: day(n.appealUntil),
    level: levelOf(n, language),
    left: rest(n, language),
    link: COMMITTEE,
  };
}
