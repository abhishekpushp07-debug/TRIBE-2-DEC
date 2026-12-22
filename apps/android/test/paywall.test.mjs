import assert from "node:assert/strict";
import { test } from "node:test";
import { source, folder } from "./glass-source.ts";

const scene = await source(folder + "PaywallScene.kt");
const rail = await source(folder + "ConfirmationRail.kt");

test("P006 PAYWALL keeps the single episode and no-charge amount on a solid summary", async () => {
  const en = await source("res/values/paywall.xml");
  const hi = await source("res/values-hi/paywall.xml");
  assert.ok(en.includes(">One-time ₹19<"));
  assert.ok(hi.includes(">एक बार ₹19<"));
  assert.ok(en.includes(">Demo only. No charge.<"));
  assert.ok(hi.includes(">सिर्फ़ डेमो है। कोई शुल्क नहीं लगेगा।<"));
  assert.ok(en.includes(">Not now<"));
  assert.ok(hi.includes(">अभी नहीं<"));
  for (const key of ["episode", "slide", "confirm", "result", "reset", "back"]) {
    const label = new RegExp('<string name="paywall_' + key + '">([^<]+)</string>', "u");
    assert.match(en.match(label)?.[1] ?? "", /[a-z]/iu, key);
    assert.match(hi.match(label)?.[1] ?? "", /\p{Script=Devanagari}/u, key);
  }
  const summary = scene.slice(scene.indexOf("private fun Summary("));
  for (const text of [
    ".background(Glass.Deep",
    "R.string.player_title",
    "R.string.paywall_price",
    "R.string.paywall_notice",
  ]) {
    assert.ok(summary.includes(text), text);
  }
});

test("P006 PAYWALL limits the rail to one uninterrupted pointer and exposes a plain button", () => {
  assert.ok(rail.includes("awaitEachGesture"));
  assert.ok(rail.includes("awaitFirstDown()"));
  assert.ok(rail.includes("changes.singleOrNull()"));
  assert.ok(rail.includes("change.id != down.id"));
  assert.ok(rail.includes("change.isConsumed"));
  assert.ok(rail.includes("change.changedToUp()"));
  assert.ok(rail.includes("finally"));
  assert.ok(rail.includes("48.dp"));
  assert.ok(scene.includes("ConfirmationRail(direction, confirm)"));
  assert.ok(scene.includes("R.string.paywall_confirm, confirm"));
  assert.ok(scene.includes("role = Role.Button"));
  assert.ok(scene.includes("heightIn(min = 48.dp)"));
  assert.ok(scene.includes("R.string.paywall_later, dismiss"));
});

test("P006 PAYWALL offers a reversible in-memory demo without access or billing", async () => {
  assert.ok(scene.includes("remember { mutableStateOf(PaywallState.READY) }"));
  assert.ok(scene.includes("R.string.paywall_reset"));
  assert.ok(scene.includes("R.string.paywall_result"));
  assert.ok(scene.includes("liveRegion = LiveRegionMode.Polite"));
  assert.ok(scene.includes(".verticalScroll("));
  assert.ok(scene.includes(".galaxy(direction)"));
  const state = await source(folder + "PaywallState.kt");
  assert.doesNotMatch(
    scene + rail + state,
    /android\.net|java\.io|rememberSaveable|BillingClient|PhoneStore|0xFF|rememberInfiniteTransition|android\.content\.Intent/u,
  );
});
