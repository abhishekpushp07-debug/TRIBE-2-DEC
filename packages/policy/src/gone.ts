// VD-512: why a drama that was once public cannot be opened. One of four fixed reasons; none names who complained
// or says that something is being checked.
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
  unavailable: { en: "This drama is not available right now.", hi: "यह ड्रामा अभी उपलब्ध नहीं है।" },
} as const;
export type GoneReason = keyof typeof GONE_REASONS;
