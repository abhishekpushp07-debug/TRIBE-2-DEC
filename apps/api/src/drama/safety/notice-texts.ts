// What a creator reads (VD-706), in English and in Hindi: what happened, by which rule, and what can be done.
import {
  ANOTHER_LEFT,
  APPEAL_TEXTS,
  type AppealKind,
  type Both,
  COMMITTEE,
  LEVELS,
  NOTHING_LEFT,
  STRIKE_GONE,
  type Said,
  TAKEN_BACK,
  both,
} from "./appeal-texts";

const RULES: Readonly<Record<string, Both<string>>> = {
  nudity: both("nudity or sexual content", "नग्नता या यौन सामग्री"),
  violence: both("violence", "हिंसा"),
  hate: both("hate against a group of people", "किसी समुदाय के प्रति नफ़रत"),
  harassment: both("harassment", "उत्पीड़न"),
  privacy: both("private details of a person", "किसी की निजी जानकारी"),
  copyright: both("somebody else's work", "किसी और की रचना"),
  unlabelled_ai: both("AI-made content without its label", "बिना लेबल के AI से बनी सामग्री"),
  spam: both("spam", "स्पैम"),
  age_rating: both("the age rating", "आयु रेटिंग"),
  intimate_image: both("a private picture of a person", "किसी व्यक्ति की निजी तस्वीर"),
  impersonation: both("pretending to be somebody else", "किसी और का रूप धरना"),
  court_order: both("an order by a court or the government", "अदालत या सरकार का आदेश"),
  channel_end: both("three strikes within 90 days", "90 दिनों में तीन स्ट्राइक"),
  safety_review: both("our safety check", "हमारी सुरक्षा जाँच"),
};
const OTHER = both("our community rules", "हमारे समुदाय के नियम");
const THINGS: Readonly<Record<string, Both<string>>> = {
  drama: both("your drama", "आपका ड्रामा"),
  episode: both("your episode", "आपका एपिसोड"),
  channel: both("your channel", "आपका चैनल"),
  comment: both("your comment", "आपकी टिप्पणी"),
};
const ACCOUNT = both("your account", "आपका खाता");

export type Kind =
  | AppealKind
  | "held"
  | "removed"
  | "frozen"
  | "lifted"
  | "channel_ended"
  | "warning"
  | "strike"
  | "labelled"
  | "label_removed"
  | "rated"
  | "rules_reminder";
/** {it} the thing, {rule} the rule, {day} the last day, {new} the new rating, {left} the rule of what is left. */
const TEXTS: Record<Kind, Both<Said>> = {
  ...APPEAL_TEXTS,
  held: {
    en: {
      title: "Under review",
      body: "Nobody can see {it} while a person checks it. Reason: {rule}. We tell you here how it ends.",
    },
    hi: {
      title: "जाँच चल रही है",
      body: "जब तक हमारी टीम जाँच रही है, {it} किसी को नहीं दिखेगा। कारण: {rule}। नतीजा आपको यहीं बताया जाएगा।",
    },
  },
  removed: {
    en: {
      title: "Removed",
      body: "We removed {it}. Reason: {rule}. If you think this is wrong, appeal here. Another person will decide within 7 days.",
    },
    hi: {
      title: "हटाया गया",
      body: "हमने {it} हटा दिया है। कारण: {rule}। अगर आपको यह ग़लत लगता है तो यहीं अपील करें। 7 दिनों में कोई दूसरा व्यक्ति फ़ैसला करेगा।",
    },
  },
  frozen: {
    en: {
      title: "Your account is paused",
      body: "You cannot upload, release or comment for now. Reason: {rule}. You can still watch. We tell you here how it ends.",
    },
    hi: {
      title: "आपका खाता रुका हुआ है",
      body: "अभी आप अपलोड, रिलीज़ या टिप्पणी नहीं कर सकते। कारण: {rule}। आप देख सकते हैं। नतीजा आपको यहीं बताया जाएगा।",
    },
  },
  lifted: {
    en: {
      title: "Restriction lifted",
      body: "This restriction on {it} has ended: {rule}.",
    },
    hi: {
      title: "रोक हटी",
      body: "{it}: यह रोक हट गई है: {rule}।",
    },
  },
  channel_ended: {
    en: {
      title: "Your channel was ended",
      body: "We ended your channel. Reason: {rule}. You can still watch. If you think this is wrong, appeal here. Another person will decide within 7 days.",
    },
    hi: {
      title: "आपका चैनल बंद कर दिया गया",
      body: "हमने आपका चैनल बंद कर दिया है। कारण: {rule}। आप देख सकते हैं। अगर आपको यह ग़लत लगता है तो यहीं अपील करें। 7 दिनों में कोई दूसरा व्यक्ति फ़ैसला करेगा।",
    },
  },
  warning: {
    en: {
      title: "A warning",
      body: "This is a warning. Reason: {rule}. It costs you nothing now. The next time is a strike and stops your uploads for a week.",
    },
    hi: {
      title: "चेतावनी",
      body: "यह एक चेतावनी है। कारण: {rule}। अभी कोई नुक़सान नहीं है। अगली बार स्ट्राइक मिलेगी और आपके अपलोड एक हफ़्ते के लिए रुक जाएँगे।",
    },
  },
  strike: {
    en: {
      title: "A strike",
      body: "Your channel got a strike. Reason: {rule}. You cannot upload or release until {day}. A strike counts for 90 days, also when you delete the video. After three strikes we may end your channel.",
    },
    hi: {
      title: "स्ट्राइक",
      body: "आपके चैनल को स्ट्राइक मिली है। कारण: {rule}। {day} तक आप अपलोड या रिलीज़ नहीं कर सकते। स्ट्राइक 90 दिन गिनी जाती है, वीडियो हटाने पर भी। तीन स्ट्राइक के बाद हम आपका चैनल बंद कर सकते हैं।",
    },
  },
  labelled: {
    en: {
      title: "AI label added",
      body: "We added the AI label to {it}, because viewers must know what is made by AI. Everything else stays as it was.",
    },
    hi: {
      title: "AI लेबल जोड़ा गया",
      body: "हमने {it} पर AI लेबल लगा दिया है, क्योंकि दर्शकों को पता होना चाहिए कि क्या AI से बना है। बाक़ी सब वैसा ही है।",
    },
  },
  label_removed: {
    en: { title: "AI label removed", body: "We took the AI label off {it}. It was not right." },
    hi: { title: "AI लेबल हटाया गया", body: "हमने {it} से AI लेबल हटा दिया है। वह सही नहीं था।" },
  },
  rated: {
    en: {
      title: "New age rating",
      body: "We changed the age rating of {it} to {new}. You can choose a higher one, not a lower one.",
    },
    hi: {
      title: "नई आयु रेटिंग",
      body: "हमने {it} की आयु रेटिंग {new} कर दी है। आप इससे ऊँची रेटिंग चुन सकते हैं, इससे नीची नहीं।",
    },
  },
  rules_reminder: {
    en: {
      title: "Our rules",
      body: "Please read our community rules, our terms and our privacy notice again. If you break them, we may remove your content or end your account.",
    },
    hi: {
      title: "हमारे नियम",
      body: "कृपया हमारे समुदाय के नियम, शर्तें और निजता सूचना फिर से पढ़ें। इन्हें तोड़ने पर हम आपकी सामग्री हटा सकते हैं या खाता बंद कर सकते हैं।",
    },
  },
};
const LOCALE = { en: "en-IN", hi: "hi-IN" };

export interface Notice {
  kind: Kind;
  rule: string;
  targetKind: string;
  until: Date | null;
  detail: string | null;
  /** The rule of what still hides it, or creator: their own wish. */
  left: string | null;
}
/** A lift says what is left, and that a strike went with it. */
function bodyFor({ kind, left, detail }: Notice, language: "en" | "hi"): string {
  const { body } = TEXTS[kind][language];
  if (kind !== "lifted") return body;
  const hidden = left === "creator" ? TAKEN_BACK : ANOTHER_LEFT;
  const rest = [left === null ? NOTHING_LEFT : hidden, ...(detail === null ? [] : [STRIKE_GONE])];
  return [body, ...rest.map((part) => part[language])].join(" ");
}
const ruleOf = (name: string | null): Both<string> => RULES[name ?? ""] ?? OTHER;
function wordsOf(n: Notice, language: "en" | "hi"): Readonly<Record<string, string>> {
  const day = new Intl.DateTimeFormat(LOCALE[language], {
    dateStyle: "long",
    timeZone: "Asia/Kolkata",
  });
  return {
    it: (THINGS[n.targetKind] ?? ACCOUNT)[language],
    rule: ruleOf(n.rule)[language],
    left: ruleOf(n.left)[language],
    level: (LEVELS[n.detail ?? ""] ?? OTHER)[language],
    new: n.detail ?? "",
    day: n.until === null ? "" : day.format(n.until),
    link: COMMITTEE,
  };
}
function said(n: Notice, language: "en" | "hi"): Said {
  const words = wordsOf(n, language);
  const filled = (text: string): string => {
    const all = text.replace(/\{(\w+)\}/gu, (_, name: string) => words[name] ?? "");
    return all.charAt(0).toUpperCase() + all.slice(1);
  };
  return { title: filled(TEXTS[n.kind][language].title), body: filled(bodyFor(n, language)) };
}
/** The way on for whoever does not agree with the end of an appeal. */
export const linkOf = ({ kind }: Notice): string | null =>
  kind === "appeal_refused" || kind === "appeal_rated" ? COMMITTEE : null;
export const inBoth = (n: Notice): Both<Said> => ({ en: said(n, "en"), hi: said(n, "hi") });
