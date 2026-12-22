// VD-110.07 (plan 07): seven plain questions, one for each reason, give a creator the rating of a drama. The phone works it out
// the same way without a call (studio/Rating.kt); test/rating.json holds the cases of both.
import { RATINGS } from "./drama";

interface Text {
  readonly en: string;
  readonly hi: string;
}
interface Question extends Text {
  readonly reason: string;
  /** The mildest first: one for each rating, and a last one that cannot be shown here. */
  readonly answers: readonly Text[];
}

export const QUESTIONS: readonly Question[] = [
  {
    reason: "themes",
    en: "How serious is the story?",
    hi: "कहानी कितनी गंभीर है?",
    answers: [
      { en: "Light, nothing heavy", hi: "हल्की फुल्की, कुछ भारी नहीं" },
      { en: "Some sad or tense moments", hi: "कुछ दुख या तनाव के पल" },
      { en: "Betrayal, divorce, bullying or crime", hi: "धोखा, तलाक़, सताना या अपराध" },
      {
        en: "Suicide, abuse at home or hatred, shown with care",
        hi: "आत्महत्या, घरेलू हिंसा या नफ़रत, संभल कर दिखाई गई",
      },
      {
        en: "It praises suicide, terror or hatred",
        hi: "आत्महत्या, आतंक या नफ़रत की तारीफ़ करती है",
      },
    ],
  },
  {
    reason: "violence",
    en: "How much violence is seen?",
    hi: "कितनी हिंसा दिखती है?",
    answers: [
      { en: "None", hi: "बिल्कुल नहीं" },
      { en: "A push or a slap, nobody is hurt", hi: "एक धक्का या थप्पड़, किसी को चोट नहीं" },
      { en: "Fights or weapons, little blood", hi: "मारपीट या हथियार, थोड़ा खून" },
      { en: "Killing, deep wounds or much blood", hi: "हत्या, गहरे घाव या बहुत खून" },
      {
        en: "Torture, rape or a cut body, shown close",
        hi: "यातना, बलात्कार या कटा शरीर, पास से दिखाया गया",
      },
    ],
  },
  {
    reason: "nudity",
    en: "How much of the body is seen?",
    hi: "शरीर कितना दिखता है?",
    answers: [
      { en: "Everybody is dressed", hi: "सब कपड़ों में हैं" },
      { en: "Men without a shirt, swimwear", hi: "बिना कमीज़ के मर्द, तैरने के कपड़े" },
      { en: "A bare back or bare legs for a moment", hi: "पल भर खुली पीठ या खुली टाँगें" },
      {
        en: "Nearly naked, no private part is seen",
        hi: "लगभग निर्वस्त्र, कोई निजी अंग नहीं दिखता",
      },
      { en: "Private parts are seen", hi: "निजी अंग दिखते हैं" },
    ],
  },
  {
    reason: "sex",
    en: "How much love and sex is there?",
    hi: "प्यार और यौन दृश्य कितने हैं?",
    answers: [
      { en: "Holding hands or a hug", hi: "हाथ पकड़ना या गले लगना" },
      { en: "A light kiss", hi: "एक हल्का चुंबन" },
      { en: "Long kisses or talk about sex", hi: "लंबे चुंबन या सेक्स की बातें" },
      { en: "Sex is understood, not seen", hi: "सेक्स समझ आता है, दिखता नहीं" },
      { en: "Sex is seen", hi: "सेक्स दिखता है" },
    ],
  },
  {
    reason: "language",
    en: "How do people speak?",
    hi: "लोग कैसे बोलते हैं?",
    answers: [
      { en: "Clean words", hi: "साफ़ शब्द" },
      { en: "Mild insults such as stupid", hi: "बेवकूफ़ जैसे हल्के ताने" },
      { en: "Rude words now and then", hi: "कभी कभी गंदे शब्द" },
      { en: "Heavy abuse, often", hi: "भारी गालियाँ, बार बार" },
      { en: "Sexual abuse in nearly every line", hi: "लगभग हर वाक्य में यौन गाली" },
    ],
  },
  {
    reason: "substance",
    en: "How much smoking, drinking or drugs is there?",
    hi: "सिगरेट, शराब या नशा कितना है?",
    answers: [
      { en: "None", hi: "बिल्कुल नहीं" },
      { en: "Somebody smokes or drinks at the side", hi: "किनारे पर कोई पीता दिखता है" },
      { en: "The main people smoke or drink", hi: "मुख्य किरदार सिगरेट या शराब पीते हैं" },
      { en: "Drugs or addiction", hi: "नशीली दवाएँ या लत" },
      {
        en: "It teaches or praises taking drugs",
        hi: "नशा करना सिखाती है या उसकी तारीफ़ करती है",
      },
    ],
  },
  {
    reason: "horror",
    en: "How frightening is it?",
    hi: "यह कितनी डरावनी है?",
    answers: [
      { en: "Not at all", hi: "बिल्कुल नहीं" },
      { en: "A dark room, a little suspense", hi: "अँधेरा कमरा, थोड़ा सस्पेंस" },
      { en: "Ghosts or sudden shocks", hi: "भूत या अचानक झटके" },
      { en: "Long fear or disturbing pictures", hi: "देर तक डर या विचलित करने वाले दृश्य" },
      { en: "Cruelty only to shock", hi: "सिर्फ़ झटका देने के लिए क्रूरता" },
    ],
  },
];
export const NOT_HERE: Text = {
  en: "A drama like this cannot be shown here.",
  hi: "ऐसा ड्रामा यहाँ नहीं दिखाया जा सकता।",
};

export type Rated =
  | { readonly kind: "rated"; readonly rating: string; readonly reasons: readonly string[] }
  /** What this drama shows would be rated A: `reasons` are the questions that say so. */
  | { readonly kind: "refused"; readonly reasons: readonly string[] };

/** One answer to each question, in their order, counted from 0. The highest one decides. */
export function ratingOf(answers: readonly number[]): Rated {
  const known = answers.every((one) => Number.isInteger(one) && one >= 0 && one <= RATINGS.length);
  if (!known || answers.length !== QUESTIONS.length) throw new RangeError("seven answers, 0 to 4");
  const highest = Math.max(...answers);
  const rating = RATINGS[highest];
  const from = (least: number) =>
    QUESTIONS.filter((_, i) => (answers[i] ?? 0) >= least).map(({ reason }) => reason);
  if (rating === undefined) return { kind: "refused", reasons: from(highest) };
  return { kind: "rated", rating, reasons: from(1) };
}
