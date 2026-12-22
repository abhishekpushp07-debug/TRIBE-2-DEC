// What both sides of a copyright claim read (VD-709), in English and in Hindi. The claim is named by its number, and neither side
// is named to the other.
import { type Both, LOCALE, type Said } from "./notice-texts";

/** What app.claim_facts() states about the claim of a notice. */
export interface ClaimFacts {
  number: string;
  /** The numbers of the episodes; none for a whole drama. */
  episodes: number[];
  dueAt: string | null;
  returnAt: string | null;
  courtAt: string | null;
}
type Language = keyof typeof LOCALE;

// A whole drama, one episode, several.
const CREATORS = {
  en: ["your drama", "your episode", "your episodes"],
  hi: ["आपका ड्रामा", "आपका एपिसोड", "आपके एपिसोड"],
};
const CLAIMANTS = {
  en: ["the drama", "episode", "episodes"],
  hi: ["यह ड्रामा", "एपिसोड", "एपिसोड"],
};
/** {it} the thing, {number} the claim, {due} the day of the decision, {back} the day it returns, {court} the day of an order. */
const TEXTS: Readonly<Record<string, Both<Said>>> = {
  claimed: {
    en: {
      title: "A copyright claim",
      body: "Somebody says this is their work: {it}. Claim {number}. Nothing changes until a person has decided, by {due} at the latest. We tell you here how it ends.",
    },
    hi: {
      title: "कॉपीराइट दावा",
      body: "किसी ने इसे अपनी रचना बताया है: {it}। दावा {number}। जब तक कोई व्यक्ति फ़ैसला नहीं करता, कुछ नहीं बदलेगा। फ़ैसला {due} तक होगा। नतीजा आपको यहीं बताया जाएगा।",
    },
  },
  claim_over: {
    en: {
      title: "The claim is over",
      body: "Claim {number} is over. It changes nothing for {it}.",
    },
    hi: {
      title: "दावा ख़त्म",
      body: "दावा {number} ख़त्म हो गया है। {it}: इससे कुछ नहीं बदला।",
    },
  },
  removed: {
    en: {
      title: "Removed after a copyright claim",
      body: "We removed {it} because of copyright claim {number}. It comes back by itself on {back} unless a court order reaches us before. If it is your own work, answer here: the claimant reads your words, never your contact. You can also appeal, and another person decides within 7 days.",
    },
    hi: {
      title: "कॉपीराइट दावे के बाद हटाया गया",
      body: "कॉपीराइट दावा {number} के कारण हमने {it} हटा दिया है। अगर उससे पहले अदालत का आदेश नहीं आया, तो {back} को यह अपने आप वापस आएगा। अगर यह आपकी अपनी रचना है तो यहीं जवाब दें: दावा करने वाला आपके शब्द पढ़ेगा, आपका संपर्क कभी नहीं। आप अपील भी कर सकते हैं, और 7 दिनों में कोई दूसरा व्यक्ति फ़ैसला करेगा।",
    },
  },
  lifted: {
    en: {
      title: "The claim no longer holds it back",
      body: "The removal of {it} because of claim {number} has ended. If nothing else stands against it, everybody can see it again.",
    },
    hi: {
      title: "दावे की रोक हटी",
      body: "{it}: दावा {number} की रोक हट गई है। अगर कोई और रोक नहीं है, तो सब इसे फिर देख सकते हैं।",
    },
  },
  claim_order: {
    en: {
      title: "A court order",
      body: "A court order about {it} reached us on {court}. It is kept with claim {number}. A person checks it within 3 hours. As long as the order stands, nobody can see it.",
    },
    hi: {
      title: "अदालत का आदेश",
      body: "{it}: अदालत का आदेश हमें {court} को मिला। यह दावा {number} के साथ रखा गया है। एक व्यक्ति 3 घंटे में इसकी जाँच करता है। जब तक आदेश लागू है, यह किसी को नहीं दिखेगा।",
    },
  },
  your_claim_removed: {
    en: {
      title: "We removed it",
      body: "Claim {number}: we removed {it}. It comes back on {back} unless a court order reaches us before. You can take your claim back at any time.",
    },
    hi: {
      title: "हमने इसे हटा दिया",
      body: "दावा {number}: हमने {it} हटा दिया है। अगर उससे पहले अदालत का आदेश नहीं आया, तो {back} को यह वापस आएगा। आप अपना दावा कभी भी वापस ले सकते हैं।",
    },
  },
  your_claim_rejected: {
    en: {
      title: "Your claim does not stand",
      body: "Claim {number} on {it} does not stand: a person has looked at your proof. You can send a new claim with better proof.",
    },
    hi: {
      title: "आपका दावा मंज़ूर नहीं हुआ",
      body: "दावा {number} ({it}) मंज़ूर नहीं हुआ: एक व्यक्ति ने आपका सबूत देखा है। बेहतर सबूत के साथ आप नया दावा भेज सकते हैं।",
    },
  },
  your_claim_answered: {
    en: {
      title: "The creator answered",
      body: "Claim {number} on {it}: the creator says it is their own work. Their answer is in your claim. Without a court order it comes back on {back}.",
    },
    hi: {
      title: "क्रिएटर ने जवाब दिया",
      body: "दावा {number} ({it}): क्रिएटर का कहना है कि यह उनकी अपनी रचना है। उनका जवाब आपके दावे में है। अदालत के आदेश के बिना {back} को यह वापस आएगा।",
    },
  },
  your_claim_returned: {
    en: {
      title: "It is back",
      body: "Claim {number} on {it}: the 21 days are over and no court order stands, so it is back. A court order that comes later still counts.",
    },
    hi: {
      title: "यह वापस आ गया है",
      body: "दावा {number} ({it}): 21 दिन पूरे हो गए और अदालत का कोई आदेश नहीं है, इसलिए यह वापस आ गया है। अदालत का आदेश बाद में आए तो भी माना जाएगा।",
    },
  },
  your_claim_order: {
    en: {
      title: "The court order reached us",
      body: "Claim {number}: a court order about {it} reached us on {court}. A person checks it within 3 hours. As long as the order stands, nobody can see it.",
    },
    hi: {
      title: "अदालत का आदेश हमें मिल गया",
      body: "दावा {number} ({it}): अदालत का आदेश हमें {court} को मिला। एक व्यक्ति 3 घंटे में इसकी जाँच करता है। जब तक आदेश लागू है, यह किसी को नहीं दिखेगा।",
    },
  },
};

interface Line {
  kind: string;
  claim: ClaimFacts | null;
}
/** The day in India, where both sides are. */
const day = (time: string | null, language: Language): string =>
  time === null
    ? ""
    : new Intl.DateTimeFormat(LOCALE[language], {
        dateStyle: "long",
        timeZone: "Asia/Kolkata",
      }).format(new Date(time));
function thing(kind: string, episodes: number[], language: Language): string {
  const names = (kind.startsWith("your_claim") ? CLAIMANTS : CREATORS)[language];
  const list = new Intl.ListFormat(LOCALE[language]).format(episodes.map(String));
  return `${names[Math.min(episodes.length, 2)] ?? ""} ${list}`.trimEnd();
}
function said(
  { kind, claim }: { kind: string; claim: ClaimFacts },
  { body, title }: Said,
  language: Language,
): Said {
  const words = body
    .replace("{it}", thing(kind, claim.episodes, language))
    .replace("{number}", claim.number)
    .replace("{due}", day(claim.dueAt, language))
    .replace("{back}", day(claim.returnAt, language))
    .replace("{court}", day(claim.courtAt, language));
  return { title, body: words };
}
/** PostgreSQL writes a time inside JSON in its own way; every answer writes it alike. */
export const utc = (time: string | null): string | null =>
  time === null ? null : new Date(time).toISOString();

/** The words of a notice about a claim, and its facts as answers write them; null for any other notice. */
export function claimWords({ kind, claim }: Line): (Both<Said> & { claim: ClaimFacts }) | null {
  const texts = TEXTS[kind];
  if (claim === null || texts === undefined) return null;
  const line = { kind, claim };
  return {
    claim: {
      ...claim,
      dueAt: utc(claim.dueAt),
      returnAt: utc(claim.returnAt),
      courtAt: utc(claim.courtAt),
    },
    en: said(line, texts.en, "en"),
    hi: said(line, texts.hi, "hi"),
  };
}
