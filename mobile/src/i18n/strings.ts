// Canonical string table (REQ-7): every user-facing string, keyed once. English is required; Hindi is filled
// for the five tabs and core actions; a missing Hindi value falls back to English (REQ-8).
// Pure TypeScript so the string test can run in plain Node.

export type Language = "en" | "hi";
export type Entry = { en: string; hi?: string };

export const strings = {
  // Tabs (fixed order lives in the navigation registry)
  "tab.home": { en: "Home", hi: "होम" },
  "tab.colleges": { en: "Colleges", hi: "कॉलेज" },
  "tab.tribes": { en: "Tribes", hi: "ट्राइब्स" },
  "tab.connections": { en: "Connections", hi: "कनेक्शन" },
  "tab.create": { en: "Create", hi: "बनाएं" },
  "nav.primary": { en: "Main sections", hi: "मुख्य हिस्से" },

  // Title bar and stacked screens
  "action.search": { en: "Search", hi: "खोजें" },
  "action.inbox": { en: "Inbox", hi: "इनबॉक्स" },
  "action.profile": { en: "Profile", hi: "प्रोफ़ाइल" },
  "action.back": { en: "Back", hi: "वापस" },
  "action.backHome": { en: "Back to Home", hi: "होम पर वापस जाएं" },
  "action.close": { en: "Close", hi: "बंद करें" },
  "wordmark.label": { en: "Tribe", hi: "Tribe" },

  // Create sheet
  "create.title": { en: "Create", hi: "बनाएं" },
  "create.subtitle": { en: "Everything you post shows who can see it", hi: "हर पोस्ट पर लिखा होगा कि उसे कौन देख सकता है" },
  "create.post": { en: "Post", hi: "पोस्ट" },
  "create.question": { en: "Question", hi: "सवाल" },
  "create.event": { en: "Event", hi: "इवेंट" },
  "create.photo": { en: "Photo", hi: "फ़ोटो" },
  "create.confession": { en: "Confession", hi: "कन्फ़ेशन" },
  "create.notYet": { en: "Not available yet", hi: "अभी उपलब्ध नहीं" },
  "audience.campus": { en: "Campus", hi: "कैंपस" },
  "audience.label": { en: "Visible to", hi: "कौन देख सकता है" },

  // Honest empty states: what is missing, then what will be here
  "empty.home.1": { en: "Nothing from your campus yet", hi: "आपके कैंपस से अभी कुछ नहीं है" },
  "empty.home.2": { en: "Posts, questions and events from your college will appear here once you join", hi: "जुड़ने के बाद आपके कॉलेज की पोस्ट, सवाल और इवेंट यहां दिखेंगे" },
  "empty.colleges.1": { en: "No colleges to show yet", hi: "दिखाने के लिए अभी कोई कॉलेज नहीं है" },
  "empty.colleges.2": { en: "Verified colleges and their public pages will be listed here", hi: "सत्यापित कॉलेज और उनके सार्वजनिक पेज यहां दिखेंगे" },
  "empty.tribes.1": { en: "Tribes are not open yet", hi: "ट्राइब्स अभी शुरू नहीं हुए हैं" },
  "empty.tribes.2": { en: "The 12 Tribes that connect students across colleges will live here", hi: "अलग-अलग कॉलेजों के छात्रों को जोड़ने वाले 12 ट्राइब्स यहां होंगे" },
  "empty.connections.1": { en: "No connections yet", hi: "अभी कोई कनेक्शन नहीं है" },
  "empty.connections.2": { en: "People you connect with on campus and in your Tribe will be listed here", hi: "कैंपस और आपके ट्राइब में जिनसे आप जुड़ेंगे, वे यहां दिखेंगे" },
  "empty.search.1": { en: "Search is not available yet", hi: "खोज अभी उपलब्ध नहीं है" },
  "empty.search.2": { en: "You will be able to find people, clubs and posts on your campus here", hi: "यहां आप अपने कैंपस के लोग, क्लब और पोस्ट खोज पाएंगे" },
  "empty.inbox.1": { en: "No messages yet", hi: "अभी कोई संदेश नहीं है" },
  "empty.inbox.2": { en: "Requests and conversations will arrive here", hi: "अनुरोध और बातचीत यहां आएंगी" },
  "empty.profile.1": { en: "You are not signed in", hi: "आपने साइन इन नहीं किया है" },
  "empty.profile.2": { en: "Your verified profile and settings will be here after sign-in", hi: "साइन इन के बाद आपकी सत्यापित प्रोफ़ाइल और सेटिंग यहां होंगी" },

  // Not-available screen
  "missing.title": { en: "This page isn't available", hi: "यह पेज उपलब्ध नहीं है" },
  "missing.body": { en: "The link may be old, or this part of Tribe is switched off", hi: "लिंक पुराना हो सकता है, या Tribe का यह हिस्सा बंद है" },
} as const satisfies Record<string, Entry>;

export type StringKey = keyof typeof strings;

/** Keys that must have Hindi values (D-21: the five tabs and core actions). */
export const requiredHindi: StringKey[] = [
  "tab.home", "tab.colleges", "tab.tribes", "tab.connections", "tab.create",
  "action.search", "action.inbox", "action.profile", "action.back", "action.backHome", "action.close",
  "create.post", "create.question", "create.event", "create.photo", "create.confession", "create.notYet",
  "audience.campus",
];

export function pick(e: Entry, lang: Language): string {
  return (lang === "hi" && e.hi) || e.en;
}

export function lookup(key: StringKey, lang: Language): string {
  return pick(strings[key], lang);
}

/** First supported language in the user's preference list; English otherwise. */
export function pickLanguage(locales: readonly string[]): Language {
  for (const l of locales) {
    const base = l.toLowerCase().split(/[-_]/)[0];
    if (base === "hi") return "hi";
    if (base === "en") return "en";
  }
  return "en";
}
