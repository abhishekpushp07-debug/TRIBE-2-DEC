// How an appeal ended, in both languages (VD-707). Who does not agree is told the way to the government's committee and its last day.
export interface Said {
  title: string;
  body: string;
}
export type Both<T> = Record<"en" | "hi", T>;
export const both = (en: string, hi: string): Both<string> => ({ en, hi });

/** The Grievance Appellate Committee of the IT Rules: 30 days from our answer. */
export const COMMITTEE = "https://gac.gov.in";
const ON = both(
  "If you do not agree, you can go to the government's Grievance Appellate Committee until {day}: {link}",
  "अगर आप सहमत नहीं हैं, तो {day} तक सरकार की शिकायत अपील समिति (Grievance Appellate Committee) के पास जा सकते हैं: {link}",
);

export type AppealKind =
  "appeal_refused" | "appeal_rated" | "strike_lifted" | "rating_lifted" | "release_held";
/** {level} the warning or the strike; the other words are those of notice-texts. */
export const APPEAL_TEXTS: Record<AppealKind, Both<Said>> = {
  appeal_refused: {
    en: {
      title: "The decision stays",
      body: `A second person looked at {it} again. The decision stays. Reason: {rule}. Your appeal costs you nothing more. ${ON.en}`,
    },
    hi: {
      title: "फ़ैसला वही रहेगा",
      body: `किसी दूसरे व्यक्ति ने {it} फिर से देखा। फ़ैसला वही रहेगा। कारण: {rule}। अपील करने से आपका और कोई नुक़सान नहीं होगा। ${ON.hi}`,
    },
  },
  appeal_rated: {
    en: {
      title: "Back with a higher age rating",
      body: `A second person looked at {it} again. This restriction has ended, and the age rating is now {new}. Reason: {rule}. A strike for it is gone. You cannot choose a lower rating. ${ON.en}`,
    },
    hi: {
      title: "ऊँची आयु रेटिंग के साथ वापस",
      body: `किसी दूसरे व्यक्ति ने {it} फिर से देखा। यह रोक हट गई है, और आयु रेटिंग अब {new} है। कारण: {rule}। इसकी स्ट्राइक भी हट गई है। आप इससे नीची रेटिंग नहीं चुन सकते। ${ON.hi}`,
    },
  },
  strike_lifted: {
    en: {
      title: "Your {level} is gone",
      body: "A second person looked again and took the {level} back. It was given for this: {rule}. It no longer counts.",
    },
    hi: {
      title: "{level} हट गई",
      body: "किसी दूसरे व्यक्ति ने फिर से देखा और {level} वापस ले ली। वह इस वजह से मिली थी: {rule}। अब वह नहीं गिनी जाएगी।",
    },
  },
  rating_lifted: {
    en: {
      title: "Our age rating is gone",
      body: "A second person looked at {it} again and took our age rating back. It is {new} now, and you decide about it again.",
    },
    hi: {
      title: "हमारी आयु रेटिंग हट गई",
      body: "किसी दूसरे व्यक्ति ने {it} फिर से देखा और हमारी आयु रेटिंग वापस ले ली। अब रेटिंग {new} है, और इसका फ़ैसला फिर से आपका है।",
    },
  },
  release_held: {
    en: {
      title: "A release is on hold",
      body: "What you planned for {it} does not go out while your channel is paused, until {day}. Please pick a new time after that.",
    },
    hi: {
      title: "रिलीज़ रुकी हुई है",
      body: "जब तक आपका चैनल रुका है, यानी {day} तक, {it} की तय की हुई रिलीज़ नहीं होगी। कृपया उसके बाद का नया समय चुनें।",
    },
  },
};

export const LEVELS: Readonly<Record<string, Both<string>>> = {
  warning: both("warning", "चेतावनी"),
  strike: both("strike", "स्ट्राइक"),
};
/** What comes after "this restriction has ended": nothing is left, another one is, or the creator's own wish. */
export const NOTHING_LEFT = both("Nothing else stands against it.", "अब इस पर और कोई रोक नहीं है।");
export const ANOTHER_LEFT = both(
  "Another one still stands: {left}. Nobody can see it until that one has ended too.",
  "एक और रोक अभी बाक़ी है: {left}। जब तक वह भी नहीं हटती, यह किसी को नहीं दिखेगा।",
);
export const TAKEN_BACK = both(
  "You took it back yourself, so it stays off.",
  "आपने इसे ख़ुद हटाया था, इसलिए यह हटा हुआ ही रहेगा।",
);
export const STRIKE_GONE = both(
  "The {level} that came with it is gone too.",
  "इसके साथ मिली {level} भी हट गई है।",
);
