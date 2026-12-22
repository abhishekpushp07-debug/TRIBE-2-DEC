// VD-718.08: English and the 22 languages of the Eighth Schedule, by their code: the English name and the language's own.
export const NOTICE_LANGUAGES = {
  en: ["English", "English"],
  as: ["Assamese", "অসমীয়া"],
  bn: ["Bengali", "বাংলা"],
  brx: ["Bodo", "बर'"],
  doi: ["Dogri", "डोगरी"],
  gu: ["Gujarati", "ગુજરાતી"],
  hi: ["Hindi", "हिन्दी"],
  kn: ["Kannada", "ಕನ್ನಡ"],
  ks: ["Kashmiri", "کٲشُر"],
  kok: ["Konkani", "कोंकणी"],
  mai: ["Maithili", "मैथिली"],
  ml: ["Malayalam", "മലയാളം"],
  mni: ["Manipuri", "ꯃꯤꯇꯩ ꯂꯣꯟ"],
  mr: ["Marathi", "मराठी"],
  ne: ["Nepali", "नेपाली"],
  or: ["Odia", "ଓଡ଼ିଆ"],
  pa: ["Punjabi", "ਪੰਜਾਬੀ"],
  sa: ["Sanskrit", "संस्कृतम्"],
  sat: ["Santali", "ᱥᱟᱱᱛᱟᱲᱤ"],
  sd: ["Sindhi", "سنڌي"],
  ta: ["Tamil", "தமிழ்"],
  te: ["Telugu", "తెలుగు"],
  ur: ["Urdu", "اردو"],
} as const satisfies Record<string, readonly [english: string, own: string]>;
export type NoticeLanguage = keyof typeof NOTICE_LANGUAGES;
export const isNoticeLanguage = (code: string): code is NoticeLanguage =>
  Object.hasOwn(NOTICE_LANGUAGES, code);
