import assert from "node:assert/strict";
import { test } from "node:test";
import { folder, source } from "./glass-source.ts";

const scene = await source(folder + "ClassScene.kt");
const card = await source(folder + "GlassToast.kt");

test("P006 a lesson toast belongs only to its completed exercise", () => {
  assert.ok(scene.includes("val before = lesson"));
  assert.ok(scene.includes("if (lesson === before)"));
  assert.ok(
    scene.includes("confirmation = it.takeIf { next -> next.completed > lesson.completed }"),
  );
  assert.ok(scene.includes("if (confirmation === step) confirmation = null"));
  assert.ok(scene.includes("update(step.undo())"));
  assert.ok(scene.includes("confirmation != null"));
  assert.ok(scene.includes("!confirming && lesson.completed > 2"));
  assert.equal(scene.match(/GlassToast\(/gu)?.length, 1);
  assert.doesNotMatch(card, /rememberSaveable|android\.net|java\.io|[Aa]nimat|PhoneStore/u);
});

test("P006 the lesson toast gives one reversible bilingual announcement", async () => {
  assert.ok(card.includes("LiveRegionMode.Polite"));
  assert.ok(card.includes("calculateRecommendedTimeoutMillis("));
  assert.ok(card.includes("containsControls = true"));
  assert.ok(card.includes("containsText = true"));
  assert.ok(card.includes("delay(timeout)"));
  assert.ok(card.includes("minWidth = 48.dp, minHeight = 48.dp"));
  assert.equal(card.match(/\.clickable\(/gu)?.length, 1);
  assert.doesNotMatch(card, /maxLines|ellipsis|0x[\dA-F]{6}/iu);
  const en = await source("res/values/lesson.xml");
  const hi = await source("res/values-hi/lesson.xml");
  /** @type {[string, string, string][]} */
  const strings = [
    ["lesson_credit", "Finished lesson %1$d", "पाठ %1$d पूरा हुआ"],
    ["lesson_remaining", "Lessons left · %1$d", "%1$d बाकी"],
    ["lesson_revert", "Undo", "वापस लें"],
  ];
  for (const [key, english, hindi] of strings) {
    assert.ok(en.includes('<string name="' + key + '">' + english + "</string>"), key);
    assert.ok(hi.includes('<string name="' + key + '">' + hindi + "</string>"), key);
    assert.ok(card.includes("R.string." + key));
  }
});
