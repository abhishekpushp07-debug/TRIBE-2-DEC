// The words of the web pages in Hindi and English. The server and the browser read this one list.
export const LANGUAGES = ["hi", "en"] as const;
export type Language = (typeof LANGUAGES)[number];

const WORDS = {
  play: ["एपिसोड {n} चलाएँ", "Play episode {n}"],
  resume: ["चलाएँ", "Play"],
  pause: ["रोकें", "Pause"],
  place: ["एपिसोड में जगह", "Place in the episode"],
  captions: ["कैप्शन", "Captions"],
  next: ["अगला एपिसोड", "Next episode"],
  player: ["प्लेयर", "Player"],
  waiting: ["लोड हो रहा है", "Loading"],
  episode: ["एपिसोड {n}", "Episode {n}"],
  episodes: ["सभी एपिसोड", "All episodes"],
  free: ["मुफ़्त", "Free"],
  behindLock: ["लॉक है", "Locked"],
  madeWithAi: ["AI से बनाया गया", "Made with AI"],
  other: ["English", "हिन्दी"],
  app: ["ऐप में खोलें", "Open in the app"],
  signIn: ["साइन इन करें", "Sign in"],
  front: ["मुखपृष्ठ पर जाएँ", "Go to the front page"],
  again: ["फिर से कोशिश करें", "Try again"],
  reload: ["पेज फिर से लोड करें", "Load the page again"],
  // Each state that ends in a card: what happened, and the one thing to do is one of the buttons above.
  locked: ["एपिसोड {n} लॉक है", "Episode {n} is locked"],
  freeOnes: ["ये एपिसोड मुफ़्त हैं", "These episodes are free"],
  over: ["यह ड्रामा यहीं तक है", "This is the end of the drama for now"],
  offline: ["आप ऑफ़लाइन हैं", "You’re offline"],
  slow: ["कनेक्शन बहुत धीमा है", "The connection is too slow"],
  refused: ["यह एपिसोड अभी नहीं चल सकता", "This episode cannot be played right now"],
  silent: ["ब्राउज़र ने आवाज़ रोक दी", "The browser stopped the sound"],
  loud: ["आवाज़ के साथ चलाएँ", "Play with sound"],
  old: [
    "यह ब्राउज़र बहुत पुराना है। इसे अपडेट करें।",
    "This browser is too old to play the episode. Update it.",
  ],
  scripts: [
    "इस ब्राउज़र में स्क्रिप्ट बंद हैं, इसलिए एपिसोड नहीं चल सकता।",
    "Scripts are switched off in this browser, so the episode cannot play.",
  ],
  unknown: ["इस लिंक पर कुछ नहीं है", "This link leads nowhere"],
  creator: ["क्रिएटर ने यह ड्रामा हटा दिया है", "The creator took this drama down"],
  rules: ["यह ड्रामा हमारे नियमों के ख़िलाफ़ था", "This drama was against our rules"],
  legal: ["यह ड्रामा कानूनी कारण से हटाया गया", "This drama was removed for a legal reason"],
  unavailable: ["यह ड्रामा अभी उपलब्ध नहीं है", "This drama is not available now"],
  away: ["हमारे सर्वर अभी व्यस्त हैं", "Our servers are busy right now"],
  age: ["16 साल और उससे बड़ों के लिए", "For people aged 16 and older"],
  ageYes: ["मैं 16 साल या उससे बड़ा हूँ", "I am 16 or older"],
  ageNo: ["वापस जाएँ", "Go back"],
} as const satisfies Record<string, readonly [string, string]>;
export type Word = keyof typeof WORDS;
export const isWord = (text: string | undefined): text is Word =>
  text !== undefined && Object.hasOwn(WORDS, text);
export const isLanguage = (text: string | null): text is Language => text === "hi" || text === "en";

/** `n` takes the place of {n}. */
export function say(word: Word, language: Language, n: string | number = ""): string {
  return WORDS[word][language === "hi" ? 0 : 1].replace("{n}", String(n));
}
/** Pages speak Hindi beside a Hindi drama and English beside every other. */
export const spoken = (language: string): Language => (language === "hi" ? "hi" : "en");
