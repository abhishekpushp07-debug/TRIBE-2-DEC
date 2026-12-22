// VD-512: why a drama that was once public cannot be opened. One of four fixed reasons (rulings 20 and 43); none names who
// complained or says that something is being checked. app.gone_reason (0140) and every 410 answer with the code.
export const GONE_REASONS = {
  creator: {
    en: "The creator has taken this drama back.",
    hi: "क्रिएटर ने यह ड्रामा वापस ले लिया है।",
  },
  rules: { en: "This drama broke our rules.", hi: "यह ड्रामा हमारे नियमों के ख़िलाफ़ था।" },
  legal: {
    en: "This drama was removed for a legal reason.",
    hi: "यह ड्रामा कानूनी कारण से हटाया गया है।",
  },
  unavailable: { en: "This drama is not available right now.", hi: "यह ड्रामा अभी उपलब्ध नहीं है।" },
} as const;
export type GoneReason = keyof typeof GONE_REASONS;
/** Under the reason, for a person who was given access to the drama (VD-512.10). */
export const ACCESS_KEPT = {
  en: "Your access is kept. When the drama comes back, it plays again. Questions? Ask us under Help.",
  hi: "आपकी पहुँच बनी हुई है। ड्रामा लौटते ही फिर चलेगा। कोई सवाल हो तो मदद में जाकर हमसे पूछें।",
} as const;
