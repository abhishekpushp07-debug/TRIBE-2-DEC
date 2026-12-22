import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

/** @param {string} path */
async function source(path) {
  try {
    return await readFile(new URL("../app/src/debug/" + path, import.meta.url), "utf8");
  } catch (err) {
    if (err instanceof Error && "code" in err && err.code === "ENOENT") return "";
    throw err;
  }
}

const folder = "kotlin/dev/tribe/app/glass/";
const scene = await source(folder + "ClubScene.kt");

test("P006 CLUB keeps the sample price on a solid surface in both locales", async () => {
  const en = await source("res/values/club.xml");
  const hi = await source("res/values-hi/club.xml");
  assert.ok(en.includes(">₹99 per month<"));
  assert.ok(hi.includes(">₹99 प्रति माह<"));
  assert.ok(en.includes(">Demo only. No charge.<"));
  assert.ok(hi.includes(">सिर्फ़ डेमो है। कोई शुल्क नहीं लगेगा।<"));
  for (const key of [
    "title",
    "tier",
    "join",
    "joining",
    "joined",
    "leave",
    "open",
    "lesson",
    "details",
  ]) {
    const re = new RegExp('<string name="club_' + key + '">([^<]+)</string>', "u");
    assert.match(en.match(re)?.[1] ?? "", /[a-z]/iu, key);
    assert.match(hi.match(re)?.[1] ?? "", /\p{Script=Devanagari}/u, key);
  }
  const price = scene.slice(
    scene.indexOf("private fun Price("),
    scene.indexOf("private fun JoinButton("),
  );
  assert.ok(price.includes(".background(Glass.Deep"));
  assert.ok(price.includes("R.string.club_price"));
  assert.ok(price.includes("R.string.club_notice"));
});

test("P006 CLUB state is reversible and confined to the composition", async () => {
  assert.ok(scene.includes("remember { mutableStateOf(ClubState.OPEN) }"));
  assert.ok(scene.includes("LaunchedEffect(state)"));
  assert.ok(scene.includes("enabled = state != ClubState.JOINING"));
  assert.ok(scene.includes("liveRegion = LiveRegionMode.Polite"));
  const state = await source(folder + "ClubState.kt");
  const art = await source(folder + "ClubCover.kt");
  assert.ok(art.includes("drawWithCache"));
  assert.ok(scene.includes(".verticalScroll("));
  assert.ok(scene.includes(".galaxy(direction)"));
  assert.doesNotMatch(
    scene + state + art,
    /android\.net|java\.io|rememberSaveable|BillingClient|PhoneStore|0xFF|rememberInfiniteTransition/u,
  );
});

test("P006 comparison opens the club, dismisses the menu first and goes back to class", async () => {
  const host = await source(folder + "CompareActivity.kt");
  assert.ok(host.includes("ClubScene(direction)"));
  assert.ok(host.includes("BackHandler(enabled = club && !showing) { club = false }"));
  assert.ok(host.includes("R.string.club_lesson"));
  assert.ok(host.includes("R.string.club_open"));
  assert.ok(host.includes("club = !club"));
});
