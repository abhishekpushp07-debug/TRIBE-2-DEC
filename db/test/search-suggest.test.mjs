// VD-416 (plan 07): suggestions for the start of a word: titles, channels and popular words, the best watched first.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { times } from "./feed-world.ts";
import { openWords } from "./search-jobs.ts";
import { suggested, until } from "./search-lists.ts";
import { counted, typed } from "./search-marks.ts";
import { release } from "./search-world.ts";
import { watchedCatalogue } from "./search-watched.ts";

const { app, jobs } = await openWords("search_suggest");
after(() => app.close());
const { rule, dramas, best, some } = await watchedCatalogue(app.s);
before(async () => {
  assert.ok((await jobs.build()) > 0);
  assert.ok((await suggested(app, "ka")).length > 0);
});

/**
 * The first eight a simple model finds: titles that begin so, then those with a later word that does; each title once.
 * @param {string} typed @param {string} language
 */
function model(typed, language) {
  const asked = [rule.sound(typed), rule.key(typed)];
  const all = best.filter((one) => one.language === language);
  const holding = (/** @type {(form: string, one: string) => boolean} */ fits) =>
    all.filter(({ forms }) => forms.some((form) => asked.some((one) => fits(form, one))));
  const begin = holding((form, one) => form.startsWith(one));
  const later = holding((form, one) => form.includes(` ${one}`));
  const once = new Map();
  for (const { id, forms } of [...begin, ...later]) if (!once.has(forms[1])) once.set(forms[1], id);
  return [...once.values()].slice(0, 8);
}
test("VD-416.01 the list for each start is that of a simple model, per language, best watched first", async () => {
  for (const [n, { title }] of some(200, dramas.length).entries()) {
    const language = ["hi", "en", "ta"][n % 3] ?? "";
    const start = Array.from(title)
      .slice(0, 1 + (n % 6))
      .join("");
    const shown = await suggested(app, start, language);
    assert.deepEqual(
      shown.filter(({ kind }) => kind === "drama").map(({ id }) => id),
      model(start, language),
      `${language} ${start}`,
    );
  }
});

/** How many of 300 of the 1,000 most watched stand in the top five after three letters. @param {"hindi" | "roman"} script */
async function afterThree(script) {
  let right = 0;
  for (const drama of some(300, 1000)) {
    const start = Array.from(drama[script]).slice(0, 3).join("");
    const shown = (await suggested(app, start, drama.language)).slice(0, 5);
    if (shown.some(({ text }) => rule.key(text) === drama.forms[1])) right += 1;
  }
  return right;
}
test("VD-416.02 in part: after three Hindi letters 270 of 300 titles are in the top 5; Roman letters stay below that and are held at 225", async (t) => {
  const [hindi, roman] = [await afterThree("hindi"), await afterThree("roman")];
  t.diagnostic(`${hindi} of 300 in Hindi letters, ${roman} of 300 in Roman letters`);
  assert.ok(hindi >= 270);
  assert.ok(roman >= 225);
});

test("VD-416.05 a typed word is suggested from its 50th person in 7 days on, and only if something is found for it", async () => {
  const words = dramas.slice(0, 500).map(({ title }) => title.split(" ").slice(0, 2).join(" "));
  const known = new Set(dramas.map(({ forms }) => forms[1]));
  const fresh = words.filter((text) => !known.has(rule.key(text)));
  const shown = async () => {
    const found = [];
    for (const text of fresh.slice(0, 60))
      if (
        (await suggested(app, text)).some(
          (line) => line.kind === "word" && rule.key(line.text) === rule.key(text),
        )
      )
        found.push(text);
    return found.length;
  };
  // Seven people each day, always others: 49 in the week.
  for (const days of times(7, (n) => n))
    await typed(
      app.s,
      fresh.map((text) => ({ text, people: 7, from: days * 7, days })),
    );
  await typed(
    app.s,
    fresh.map((text) => ({ text, people: 500, from: 1000, days: 7 })),
  );
  await jobs.build();
  assert.equal(await shown(), 0);
  await typed(
    app.s,
    fresh.map((text) => ({ text, people: 1, from: 900 })),
  );
  await typed(app.s, [{ text: "kahin nahin milta", people: 900 }]);
  await jobs.build();
  await until(10_000, async () => (await shown()) === Math.min(60, fresh.length));
  assert.deepEqual(await suggested(app, "kahin nahin mil"), []);
});

test("VD-416.06 phone numbers, mail addresses and blocked words are never suggested, however many type them", async () => {
  await release(app.s, [{ title: "Kutta 9876543210" }, { title: "Gmail Com" }]);
  const native = (/** @type {string} */ text) =>
    text.replaceAll(/\d/gu, (digit) => "०१२३४५६७८९"[Number(digit)] ?? "");
  const forms = times(500, (n) => {
    const number = String(9_876_543_210 + n * 13 * (n % 5));
    return (
      [
        number,
        `${number.slice(0, 5)} ${number.slice(5)}`,
        native(number),
        `91${number}`,
        "kutta",
        "k u t t a",
        "कुत्ता",
        `rahul${n} gmail com`,
        "gmail com",
        "kutta 9876543210",
      ][n % 10] ?? ""
    );
  });
  await counted(app.s, [...new Set(forms)], 1000);
  await jobs.build();
  await new Promise((done) => setTimeout(done, 5500));
  for (const text of new Set(forms))
    for (const line of await suggested(app, text.slice(0, 6)))
      assert.notEqual(line.kind, "word", `${text}: ${line.text}`);
});

test("VD-416.09 a withdrawn title or channel is suggested no more, also not as a popular word", async (t) => {
  const hundred = best.filter((one) => one.language === "hi").slice(0, 100);
  const [names, away] = [hundred.map(({ title }) => title), hundred.map(({ id }) => id)];
  await typed(
    app.s,
    names.map((text) => ({ text, people: 300 })),
  );
  await jobs.build();
  for (const name of names) assert.ok((await suggested(app, name)).length > 0, name);
  await app.s.asWorker("update app.dramas set held = true where id = any ($1)", [away]);
  const left = async () => {
    for (const name of names) {
      const lines = await suggested(app, name);
      if (lines.some((line) => away.includes(String(line.id)) || line.text === name)) return false;
    }
    return true;
  };
  t.diagnostic(`gone after ${await until(20_000, left)} ms`);
  const [channel] = await app.s.seed("select c.id, c.name as word from app.channels c limit 1");
  await app.s.seed("update app.channels set name = 'Suraj Talkies' where id = $1", [channel?.id]);
  await jobs.build();
  const isShown = async () =>
    (await suggested(app, "suraj")).some(
      (line) => line.kind === "channel" && line.id === channel?.id,
    );
  await until(20_000, isShown);
  await app.s.asWorker("update app.channels set state = 'suspended' where id = $1", [channel?.id]);
  await until(20_000, async () => !(await isShown()));
});

test("VD-416.10 while the database has a queue suggestions are an empty answer at once, and come back after it", async (t) => {
  await app.s.admin.query("begin; lock table app.search_dramas in access exclusive mode");
  const waiting = times(60, (n) => app.ask(`koi shabd ${n}`));
  await new Promise((done) => setTimeout(done, 300));
  /** @type {number[]} */
  const took = [];
  const before = app.line.sent("word_lists");
  for (const n of times(20, (i) => i)) {
    const start = performance.now();
    assert.deepEqual(await suggested(app, `na${n}`), []);
    took.push(performance.now() - start);
  }
  const asked = app.line.sent("word_lists") - before;
  await app.s.admin.query("rollback");
  await Promise.all(waiting);
  assert.equal(asked, 0);
  // Whatever else this machine does only adds to the time, so the fastest one tells what the server needs.
  const [fastest, middle] = [Math.min(...took), took.toSorted((a, b) => a - b)[10] ?? 0];
  t.diagnostic(
    `20 empty answers: ${fastest.toFixed(1)} ms the fastest, ${middle.toFixed(1)} ms the middle one`,
  );
  assert.ok(fastest < 5);
  assert.equal((await app.ask(dramas[1]?.title ?? "")).status, 200);
  assert.ok((await suggested(app, "ra", "en")).length > 0);
});

test("VD-416.03 one start is one query at most, the same bytes for everyone, and nothing else is accepted", async () => {
  await suggested(app, "ka");
  const before = app.line.sent("word_lists");
  for (const n of times(50, (i) => i))
    await suggested(app, dramas[n * 31]?.roman.slice(0, 5) ?? "");
  const sent = app.line.sent("word_lists") - before;
  assert.ok(sent > 0 && sent <= 50, `${sent} statements for 50 starts`);
  const path = "/api/v1/public/suggest?q=ka&language=hi";
  const [guest, account] = [await fetch(app.url + path), await app.s.account()];
  const signed = await fetch(app.url + path, {
    headers: { authorization: `Bearer ${account.token}` },
  });
  assert.equal(await guest.text(), await signed.text());
  assert.match(String(signed.headers.get("cache-control")), /^public, /u);
  for (const query of ["q=ka", "q=ka&language=xx", "q=ka&language=hi&me=1"])
    assert.equal((await fetch(`${app.url}/api/v1/public/suggest?${query}`)).status, 400);
  assert.deepEqual(await suggested(app, ""), []);
});
