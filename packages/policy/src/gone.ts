// VD-512: why a drama that was once public cannot be opened. One of four fixed reasons; none names who complained.
// app.gone_reason (0031) answers with the code; every screen shows the same sentence for it.
export const GONE_REASONS = {
  withdrawn: {
    en: "The creator has taken this drama back.",
    hi: "क्रिएटर ने यह ड्रामा वापस ले लिया है।",
  },
  rules: { en: "This drama broke our rules.", hi: "यह ड्रामा हमारे नियमों के ख़िलाफ़ था।" },
  legal: {
    en: "This drama was removed for a legal reason.",
    hi: "यह ड्रामा कानूनी कारण से हटाया गया है।",
  },
  checking: { en: "We are checking this drama.", hi: "हम इस ड्रामा की जाँच कर रहे हैं।" },
} as const;
export type GoneReason = keyof typeof GONE_REASONS;
