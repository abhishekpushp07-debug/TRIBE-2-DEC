// The parts that the notices are made of (VD-706), in English and in Hindi: the thing, the reason, the place and the days.
// In Hindi a thing always stands before a postposition (को, पर, से), so its form is the oblique one.
export type Language = "en" | "hi";
export type Both<T> = Record<Language, T>;
export const both = (en: string, hi: string): Both<string> => ({ en, hi });

const RULES: Readonly<Record<string, Both<string>>> = {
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
const THINGS: Readonly<Record<string, Both<string>>> = {
  drama: both("your drama", "आपके ड्रामा"),
  episode: both("your episode", "आपके एपिसोड"),
  channel: both("your channel", "आपके चैनल"),
  comment: both("your comment", "आपकी टिप्पणी"),
};
const ACCOUNT = both("your account", "आपके खाते");
/** When not all of it went: what of it. */
const PARTS: Readonly<Record<string, Both<(it: string) => string>>> = {
  cover: { en: (it) => `the cover of ${it}`, hi: (it) => `${it} के कवर` },
  trailer: { en: (it) => `the trailer of ${it}`, hi: (it) => `${it} के ट्रेलर` },
  captions: { en: (it) => `captions of ${it}`, hi: (it) => `${it} के कैप्शन` },
  sound: { en: (it) => `a sound track of ${it}`, hi: (it) => `${it} के साउंड ट्रैक` },
};
const ACTS: Readonly<Record<string, Both<string>>> = {
  upload: both("upload", "अपलोड"),
  release: both("release", "रिलीज़"),
  comment: both("comment", "टिप्पणी"),
  change: both("change your channel or delete anything", "चैनल में बदलाव"),
};
/** The acts that a pause names; without a name it stops them all. */
export function actsOf(detail: string | null, language: Language): string {
  const names = detail === null ? Object.keys(ACTS) : detail.split("_");
  const words = names.flatMap((name) => ACTS[name]?.[language] ?? []);
  return new Intl.ListFormat(language, { type: "disjunction" }).format(words);
}

export interface About {
  rule: string;
  targetKind: string;
  /** The title and the number are null when the notice is about neither, or when the drama is gone. */
  drama: string | null;
  episode: number | null;
  second: number | null;
  /** How many things the act met; the first of them is named. */
  count: number;
  /** The new age rating, the part that went when not all did, or the acts that a pause stops. */
  detail: string | null;
}
function wholeThing({ targetKind, drama, episode }: About, language: Language): string {
  const thing = (THINGS[targetKind] ?? ACCOUNT)[language];
  if (drama === null) return thing;
  if (targetKind === "drama") return `${thing} “${drama}”`;
  if (targetKind !== "episode" || episode === null) return thing;
  const number = String(episode);
  return language === "en" ? `episode ${number} of “${drama}”` : `“${drama}” के एपिसोड ${number}`;
}
function oneThing(n: About, language: Language): string {
  const [it, part] = [wholeThing(n, language), n.detail === null ? undefined : PARTS[n.detail]];
  return part === undefined ? it : part[language](it);
}
export function thing(n: About, language: Language): string {
  if (n.count === 1) return oneThing(n, language);
  const more = String(n.count - 1);
  return oneThing(n, language) + (language === "en" ? ` and ${more} more` : ` और ${more} अन्य`);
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
export function reason(n: About, language: Language): string {
  const [why, where] = [(RULES[n.rule] ?? OTHER)[language], place(n, language)];
  return where === "" ? why : `${why}, ${where}`;
}

const DAYS = both("en-IN", "hi-IN");
export const dayOf = (at: Date, language: Language): string =>
  new Intl.DateTimeFormat(DAYS[language], { dateStyle: "long", timeZone: "Asia/Kolkata" }).format(
    at,
  );
