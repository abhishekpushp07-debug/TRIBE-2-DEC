// VD-516: the filter by itself. Tricks are caught, ordinary lines pass, and no outside link gets by.
import assert from "node:assert/strict";
import { before, test } from "node:test";

/** @type {typeof import("../../packages/policy/dist/words/api.js")} */
let filter;
before(async () => {
  filter = await import("../../packages/policy/dist/words/api.js").catch(() =>
    assert.fail("the word filter exists"),
  );
});

const BAD = ["kamina", "harami", "kutiya", "haramkhor", "porn"];
/** @param {string} word @param {(letter: string, at: number) => string} change */
const each = (word, change) => Array.from(word).map(change).join("");
/** @type {Record<string, (word: string) => string[]>} */
const TRICKS = {
  spaces: (word) => [each(word, (x) => `${x} `), each(word, (x) => `${x}  `)],
  signs: (word) => [".", "*", "-", "_", "|"].map((sign) => Array.from(word).join(sign)),
  digits: (word) => [
    word.replaceAll("a", "4").replaceAll("i", "1"),
    word.replaceAll("o", "0"),
    word.replaceAll("a", "@"),
  ],
  zero_width: (word) =>
    ["\u200b", "\u200d", "\u2060", "\u00ad"].map((sign) => Array.from(word).join(sign)),
  mixed_scripts: (word) => [
    word.replaceAll("a", "а"),
    word.replaceAll("o", "о").replaceAll("i", "і"),
    word.replaceAll("p", "р"),
  ],
  stretched: (word) => [
    each(word, (x) => x.repeat(3)),
    each(word, (x, at) => (at % 2 === 1 ? x.repeat(6) : x)),
  ],
  case_and_width: (word) => [
    word.toUpperCase(),
    each(word, (x, at) => (at % 2 === 1 ? x.toUpperCase() : x)),
    each(word, (x) => String.fromCodePoint((x.codePointAt(0) ?? 0) + 0xfee0)),
  ],
  accents: (word) => [word.replaceAll("a", "á"), word.replaceAll("i", "ī")],
  glued_ends: (word) => [`${word}!!!`, `"${word}"`, `😡${word}😡`],
};

test("disguised words are caught, trick by trick", () => {
  let [tried, caught] = [0, 0];
  /** @type {Record<string, string>} */
  const shares = {};
  for (const [trick, spell] of Object.entries(TRICKS)) {
    const forms = BAD.flatMap((word) => spell(word).map((form) => ({ word, form })));
    const hits = forms.filter(({ word, form }) =>
      filter.plain(`tu ${form} hai`).includes(` ${filter.plain(word).trim()} `),
    );
    shares[trick] = `${hits.length}/${forms.length}`;
    tried += forms.length;
    caught += hits.length;
  }
  const hindi = {
    कमीना: "kamina",
    कुतिया: "kutiya",
    हरामी: "harami",
    "ह रा मी": "harami",
    बच्ची: "bachi",
  };
  for (const [text, word] of Object.entries(hindi))
    assert.ok(filter.plain(text).includes(` ${word} `), text);
  console.log(JSON.stringify({ evidence: "VD-516.02", tried, caught, shares }));
  assert.ok(caught / tried >= 0.95, JSON.stringify(shares));
});

const LINKS = [
  "https://example.com/a",
  "http://example.com",
  "www.example.com",
  "example.com",
  "Example.Com/path",
  "example . com",
  "example .com",
  "example dot com",
  "example DOT com",
  "example(dot)com",
  "example[.]com",
  "example (.) com",
  "hxxps://example.com",
  "bit.ly/abc",
  "t.me/joinus",
  "wa.me/911234",
  "movies-hub.xyz",
  "example\u200b.com",
  "ｅｘａｍｐｌｅ．ｃｏｍ",
  "example डॉट कॉम",
  "example。com",
  "watch at films.co.in now",
  "http : // example . com",
  "join satta.win/join now",
  "1xbet.ru best odds",
  "earnfast.vip daily money",
  "lucky.bet",
  "example.click",
  "example.dev",
  "example.ai",
  "example.to/abc",
  "example.money/abc",
  "example .in",
  "example.соm",
  "еxample.cоm",
  "example dot xyz",
];
test("every outside link is seen, however it is written", () => {
  assert.deepEqual(
    LINKS.filter((text) => filter.signOf(text) !== "LINK"),
    [],
  );
});

test("phone numbers are seen in any digits, with any signs between them", () => {
  const numbers = [
    "9876543210",
    "+91 98765 43210",
    "98765-43210",
    "98 76 54 32 10",
    "९८७६५४३२१०",
    "(987) 654.3210",
    "call 98765/43210",
    "98765_43210",
    "98765,43210",
    "98765|43210",
    "98765 ~ 43210",
    "9*8*7*6*5*4*3*2*1*0",
    "৯৮৭৬৫৪৩২১০",
    "૯૮૭૬૫૪૩૨૧૦",
    "௯௮௭௬௫௪௩௨௧௦",
    "0 98765 43210",
    "919876543210",
    "+44 20 7946 0958",
  ];
  assert.deepEqual(
    numbers.filter((text) => filter.signOf(text) !== "NUMBER"),
    [],
  );
});

const CLEAN =
  `Nice|next part|Next part kab aayega?|Mast hai bhai|bahut accha laga|बहुत अच्छा लगा|अगला भाग कब आएगा|So sad.Then happy|Episode 12 was the best
wow!!!|❤️❤️❤️|10/10|100% recommended|Season 2 please|hero ki acting ekdum mast|villain ko maro|Maa ka role dil chhu gaya|Best drama of 2026
Kaminari san|Scunthorpe|Class 10 mein dekha tha|Assam se hoon|Sussex|Essex mein shooting hui kya|Kutch ka scene|Haryana wale like karo|Kanpur|Pune
main ro padi|rona aa gaya yaar|kya twist tha!|1:23 pe dekho|ep 5 ka end...|I watched it 3 times|12 episodes in 1 day|kal exam hai phir bhi dekh rahi hoon
नायक की एक्टिंग गजब|कहानी में दम है|माँ वाला सीन|बच्चे भी देख सकते हैं|child actor is superb|the kid is so cute|bachi kitni pyari hai|school wala scene
Music kisne diya?|Song ka naam batao|Title track please|love from Nepal|Love from Dhaka|Who is watching in December|Anyone from Bihar?|subtitle Tamil mein do
Hero ka naam kya hai|Isko 50 lakh milna chahiye|1 crore views soon|Ye to real story lagti hai|police wala seen mast|doctor sahab great|Dil jeet liya
kaatil adaayein|jaan hai to jahan hai|maar diya jaaye|kill bill vibes|acid test for the hero|free mein dekh raha hoon|recharge khatam ho gaya|loan wala scene
online dekha|telegram ka zamana gaya|join us in praying|earn respect|money heist jaisa|ye kahani meri hai|sabse accha episode 7|part 8 upload karo
Good.Very good|kya baat.kya baat|ok.thanks|3.5 stars|Rs.500 wala scene|a.m. or p.m.?|Mr.Sharma op|U.P. se|M.P. wale|wait... what?|no.1 drama|vol.2 please
red dot in the frame|Connect the dot in the story|Ep 10 11 12 13 14 are the best|2023 2024 2025 best years|10/10 10/10 10/10|1:23, 2:45, 3:10, 4:20
budget 10,00,00,000 tha|10:30 se 11:45 tak 2024 mein|1/10/2024 se 5/11/2025|3.5/5 from me|from this scene to/from that|good to go`.split(
    /[|\n]/u,
  );
test("ordinary lines and place names pass", () => {
  const lists = [
    ...BAD,
    "kil you",
    "jan se mar dunga",
    "acid atack",
    "earn money online",
    "fri recharge",
    "loan aproved",
    "join my telegram",
  ];
  const wrong = CLEAN.filter((text) => {
    const form = filter.plain(text);
    return (
      filter.signOf(text) !== null ||
      lists.some((word) => form.includes(` ${filter.plain(word).trim()} `))
    );
  });
  console.log(JSON.stringify({ evidence: "VD-516.03", lines: CLEAN.length, held: wrong }));
  assert.deepEqual(wrong, []);
});
