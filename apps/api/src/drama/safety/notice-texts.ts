// What a creator reads (VD-706), in English and in Hindi: what happened and when, by which rule and where it was seen, and
// last what they can do now.
import { type About, type Both, both, COMMITTEE, type Language, ON, wordsOf } from "./notice-words";

export interface Said {
  title: string;
  body: string;
}
interface Text {
  title: string;
  /** Its words in braces are those of wordsOf. */
  act: string;
  /** The next step where no appeal is open. */
  next: string;
}
export type Kind =
  | "held"
  | "removed"
  | "frozen"
  | "lifted"
  | "channel_ended"
  | "appeal_refused"
  | "appeal_rated"
  | "strike_lifted"
  | "rating_lifted"
  | "release_held"
  | "warning"
  | "strike"
  | "labelled"
  | "label_removed"
  | "rated"
  | "rules_reminder";
const TEXTS: Record<Kind, Both<Text>> = {
  held: {
    en: {
      title: "Under review",
      act: "On {day} we hid {it} until a person has checked. Reason: {why}.",
      next: "We tell you here how it ends.",
    },
    hi: {
      title: "जाँच चल रही है",
      act: "{day} को हमने {it} को छिपा दिया है, जब तक हमारी टीम जाँच पूरी नहीं कर लेती। कारण: {why}।",
      next: "नतीजा आपको यहीं बताया जाएगा।",
    },
  },
  removed: {
    en: {
      title: "Removed",
      act: "On {day} we removed {it}. Reason: {why}.",
      next: "Please read our rules before you upload again.",
    },
    hi: {
      title: "हटाया गया",
      act: "{day} को हमने {it} को हटा दिया। कारण: {why}।",
      next: "फिर से अपलोड करने से पहले हमारे नियम पढ़ें।",
    },
  },
  frozen: {
    en: {
      title: "Your account is paused",
      act: "On {day} we paused your account: you cannot upload, release or comment for now. Reason: {why}. You can still watch.",
      next: "We tell you here how it ends.",
    },
    hi: {
      title: "आपका खाता रुका हुआ है",
      act: "{day} को हमने आपका खाता रोक दिया: अभी आप अपलोड, रिलीज़ या टिप्पणी नहीं कर सकते। कारण: {why}। आप देख सकते हैं।",
      next: "नतीजा आपको यहीं बताया जाएगा।",
    },
  },
  lifted: {
    en: {
      title: "Restriction lifted",
      act: "The restriction on {it} ended on {day}: {why}.",
      next: "{left}",
    },
    hi: {
      title: "रोक हटी",
      act: "{it} पर लगी रोक {day} को हट गई: {why}।",
      next: "{left}",
    },
  },
  channel_ended: {
    en: {
      title: "Your channel was ended",
      act: "On {day} we ended your channel. Reason: {why}.",
      next: "You can still watch.",
    },
    hi: {
      title: "आपका चैनल बंद कर दिया गया",
      act: "{day} को हमने आपका चैनल बंद कर दिया। कारण: {why}।",
      next: "आप देख सकते हैं।",
    },
  },
  appeal_refused: {
    en: {
      title: "The decision stays",
      act: "On {day} a second person looked at {it} again. The decision stays. Reason: {why}.",
      next: `Your appeal costs you nothing more. ${ON.en}`,
    },
    hi: {
      title: "फ़ैसला वही रहेगा",
      act: "{day} को किसी दूसरे व्यक्ति ने {it} को फिर से देखा। फ़ैसला वही रहेगा। कारण: {why}।",
      next: `अपील करने से आपका और कोई नुक़सान नहीं होगा। ${ON.hi}`,
    },
  },
  appeal_rated: {
    en: {
      title: "Back with a higher age rating",
      act: "On {day} a second person looked at {it} again. This restriction has ended, and the age rating is now {new}. Reason: {why}. A strike for it is gone.",
      next: `You cannot choose a lower rating. ${ON.en}`,
    },
    hi: {
      title: "ऊँची आयु रेटिंग के साथ वापस",
      act: "{day} को किसी दूसरे व्यक्ति ने {it} को फिर से देखा। यह रोक हट गई है, और आयु रेटिंग अब {new} है। कारण: {why}। इसकी स्ट्राइक भी हट गई है।",
      next: `आप इससे नीची रेटिंग नहीं चुन सकते। ${ON.hi}`,
    },
  },
  strike_lifted: {
    en: {
      title: "Your {level} is gone",
      act: "On {day} a second person looked again and took the {level} back. It was given for this: {why}.",
      next: "It no longer counts.",
    },
    hi: {
      title: "{level} हट गई",
      act: "{day} को किसी दूसरे व्यक्ति ने फिर से देखा और {level} वापस ले ली। वह इस वजह से मिली थी: {why}।",
      next: "अब वह नहीं गिनी जाएगी।",
    },
  },
  rating_lifted: {
    en: {
      title: "Our age rating is gone",
      act: "On {day} a second person looked at {it} again and took our age rating back. It is {new} now.",
      next: "You decide about it again.",
    },
    hi: {
      title: "हमारी आयु रेटिंग हट गई",
      act: "{day} को किसी दूसरे व्यक्ति ने {it} को फिर से देखा और हमारी आयु रेटिंग वापस ले ली। अब रेटिंग {new} है।",
      next: "इसका फ़ैसला फिर से आपका है।",
    },
  },
  release_held: {
    en: {
      title: "A release is on hold",
      act: "What you planned for {it} does not go out while your channel is paused, until {until}.",
      next: "Please pick a new time after that.",
    },
    hi: {
      title: "रिलीज़ रुकी हुई है",
      act: "जब तक आपका चैनल रुका है, यानी {until} तक, {it} की तय की हुई रिलीज़ नहीं होगी।",
      next: "कृपया उसके बाद का नया समय चुनें।",
    },
  },
  warning: {
    en: {
      title: "A warning",
      act: "On {day} you got a warning for {it}. Reason: {why}. It costs you nothing now. The next time is a strike and stops your uploads for a week.",
      next: "Please read our rules.",
    },
    hi: {
      title: "चेतावनी",
      act: "{day} को आपको {it} के लिए चेतावनी मिली। कारण: {why}। अभी कोई नुक़सान नहीं है। अगली बार स्ट्राइक मिलेगी और आपके अपलोड एक हफ़्ते के लिए रुक जाएँगे।",
      next: "हमारे नियम पढ़ें।",
    },
  },
  strike: {
    en: {
      title: "A strike",
      act: "On {day} your channel got a strike for {it}. Reason: {why}. You cannot upload or release until {until}. A strike counts for 90 days, also when you delete the video. After three strikes we may end your channel.",
      next: "Please read our rules.",
    },
    hi: {
      title: "स्ट्राइक",
      act: "{day} को आपके चैनल को {it} के लिए स्ट्राइक मिली। कारण: {why}। {until} तक आप अपलोड या रिलीज़ नहीं कर सकते। स्ट्राइक 90 दिन गिनी जाती है, वीडियो हटाने पर भी। तीन स्ट्राइक के बाद हम आपका चैनल बंद कर सकते हैं।",
      next: "हमारे नियम पढ़ें।",
    },
  },
  labelled: {
    en: {
      title: "AI label added",
      act: "On {day} we added the AI label to {it}. Reason: {why}. Viewers must know what is made by AI. Everything else stays as it was.",
      next: "You do not have to do anything.",
    },
    hi: {
      title: "AI लेबल जोड़ा गया",
      act: "{day} को हमने {it} पर AI लेबल लगा दिया। कारण: {why}। दर्शकों को पता होना चाहिए कि क्या AI से बना है। बाक़ी सब वैसा ही है।",
      next: "आपको कुछ नहीं करना है।",
    },
  },
  label_removed: {
    en: {
      title: "AI label removed",
      act: "On {day} we took the AI label off {it}. It was not right.",
      next: "You do not have to do anything.",
    },
    hi: {
      title: "AI लेबल हटाया गया",
      act: "{day} को हमने {it} से AI लेबल हटा दिया। वह सही नहीं था।",
      next: "आपको कुछ नहीं करना है।",
    },
  },
  rated: {
    en: {
      title: "New age rating",
      act: "On {day} we changed the age rating of {it} to {new}. Reason: {why}.",
      next: "You can choose a higher rating, not a lower one.",
    },
    hi: {
      title: "नई आयु रेटिंग",
      act: "{day} को हमने {it} की आयु रेटिंग {new} कर दी। कारण: {why}।",
      next: "आप इससे ऊँची रेटिंग चुन सकते हैं, इससे नीची नहीं।",
    },
  },
  rules_reminder: {
    en: {
      title: "Our rules",
      act: "Please read our community rules, our terms and our privacy notice again.",
      next: "If you break them, we may remove your content or end your account.",
    },
    hi: {
      title: "हमारे नियम",
      act: "कृपया हमारे समुदाय के नियम, शर्तें और निजता सूचना फिर से पढ़ें।",
      next: "इन्हें तोड़ने पर हम आपकी सामग्री हटा सकते हैं या खाता बंद कर सकते हैं।",
    },
  },
};
/** {last} the last day of an appeal. */
const APPEAL = {
  possible: both(
    "If you think this is wrong, appeal here until {last}. Another person decides within 7 days.",
    "अगर आपको यह ग़लत लगता है तो {last} तक यहीं अपील करें। 7 दिनों में कोई दूसरा व्यक्ति फ़ैसला करेगा।",
  ),
  open: both(
    "Your appeal is open. Another person decides within 7 days.",
    "आपकी अपील खुली है। 7 दिनों में कोई दूसरा व्यक्ति फ़ैसला करेगा।",
  ),
};

export interface Notice extends About {
  kind: Kind;
  appeal: "possible" | "open" | "upheld" | "overturned" | "rated" | null;
}
function said(n: Notice, language: Language): Said {
  const { title, act, next } = TEXTS[n.kind][language];
  const step = n.appeal === "possible" || n.appeal === "open" ? APPEAL[n.appeal][language] : next;
  const words = wordsOf(n, language);
  // One pass: braces in a title stay what they are.
  const fill = (text: string): string =>
    text.replace(/\{(\w+)\}/gu, (_, name: string) => words[name] ?? "");
  return { title: fill(title), body: fill(`${act} ${step}`) };
}
/** The way on for whoever does not agree with the end of an appeal. */
export const linkOf = ({ kind }: Notice): string | null =>
  kind === "appeal_refused" || kind === "appeal_rated" ? COMMITTEE : null;
export const inBoth = (n: Notice): Both<Said> => ({ en: said(n, "en"), hi: said(n, "hi") });
