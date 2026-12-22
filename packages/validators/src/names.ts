// VD-110.12 (plan 07): what people read in place of a code: in English and in Hindi, and a language also in its own script.
interface Name {
  readonly en: string;
  readonly hi: string;
}
interface LanguageName extends Name {
  readonly own: string;
}
type Names<T extends Name> = Readonly<Record<string, T>>;

export const LANGUAGE_NAMES: Names<LanguageName> = {
  hi: { en: "Hindi", hi: "हिंदी", own: "हिंदी" },
  en: { en: "English", hi: "अंग्रेज़ी", own: "English" },
  bn: { en: "Bengali", hi: "बांग्ला", own: "বাংলা" },
  te: { en: "Telugu", hi: "तेलुगु", own: "తెలుగు" },
  mr: { en: "Marathi", hi: "मराठी", own: "मराठी" },
  ta: { en: "Tamil", hi: "तमिल", own: "தமிழ்" },
  ur: { en: "Urdu", hi: "उर्दू", own: "اردو" },
  gu: { en: "Gujarati", hi: "गुजराती", own: "ગુજરાતી" },
  kn: { en: "Kannada", hi: "कन्नड़", own: "ಕನ್ನಡ" },
  or: { en: "Odia", hi: "ओड़िया", own: "ଓଡ଼ିଆ" },
  ml: { en: "Malayalam", hi: "मलयालम", own: "മലയാളം" },
  pa: { en: "Punjabi", hi: "पंजाबी", own: "ਪੰਜਾਬੀ" },
  as: { en: "Assamese", hi: "असमिया", own: "অসমীয়া" },
  bho: { en: "Bhojpuri", hi: "भोजपुरी", own: "भोजपुरी" },
};
export const GENRE_NAMES: Names<Name> = {
  romance: { en: "Romance", hi: "रोमांस" },
  family: { en: "Family", hi: "परिवार" },
  revenge: { en: "Revenge", hi: "बदला" },
  thriller: { en: "Thriller", hi: "थ्रिलर" },
  crime: { en: "Crime", hi: "अपराध" },
  mystery: { en: "Mystery", hi: "रहस्य" },
  comedy: { en: "Comedy", hi: "कॉमेडी" },
  horror: { en: "Horror", hi: "डरावनी" },
  fantasy: { en: "Fantasy", hi: "फैंटेसी" },
  action: { en: "Action", hi: "एक्शन" },
  youth: { en: "Youth", hi: "युवा" },
  history: { en: "History", hi: "इतिहास" },
  devotional: { en: "Devotional", hi: "भक्ति" },
  social: { en: "Society", hi: "समाज" },
};
export const RATING_NAMES: Names<Name> = {
  U: { en: "For everyone", hi: "सब के लिए" },
  UA7: { en: "For 7 years and older", hi: "7 साल और उससे बड़ों के लिए" },
  UA13: { en: "For 13 years and older", hi: "13 साल और उससे बड़ों के लिए" },
  UA16: { en: "For 16 years and older", hi: "16 साल और उससे बड़ों के लिए" },
};
/** The reasons of a rating. */
export const DESCRIPTOR_NAMES: Names<Name> = {
  themes: { en: "Serious themes", hi: "गंभीर विषय" },
  violence: { en: "Violence", hi: "हिंसा" },
  nudity: { en: "Nudity", hi: "नग्नता" },
  sex: { en: "Sex", hi: "यौन दृश्य" },
  language: { en: "Strong language", hi: "गाली गलौज" },
  substance: { en: "Alcohol, tobacco or drugs", hi: "शराब, तंबाकू या नशा" },
  horror: { en: "Frightening scenes", hi: "डरावने दृश्य" },
};
