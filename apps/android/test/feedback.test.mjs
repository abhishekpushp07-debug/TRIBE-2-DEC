import assert from "node:assert/strict";
import { test } from "node:test";
import { source, folder } from "./glass-source.ts";

test("P006 feedback delegates to Android with no vibration permission or override", async () => {
  const map = await source(folder + "Feedback.kt");
  assert.ok(map.includes("performHapticFeedback(effect)"));
  assert.ok(map.includes("Build.VERSION.SDK_INT"));
  assert.doesNotMatch(map, /FLAG_IGNORE|Vibrator|VibrationEffect|android\.net|delay\(/u);
  assert.doesNotMatch(await source("AndroidManifest.xml"), /android\.permission\.VIBRATE/u);
});

test("P006 feedback follows state changes and intentional release only", async () => {
  const host = await source(folder + "CompareActivity.kt");
  const player = await source(folder + "PlayerScene.kt");
  const lesson = await source(folder + "ClassScene.kt");
  const rail = await source(folder + "ConfirmationRail.kt");
  assert.ok(host.includes("if (feed != it) view.signal(Feedback.SELECTION)"));
  assert.ok(player.includes("if (!active) view.signal(Feedback.SELECTION)"));
  assert.ok(
    lesson.includes("if (it.completed > lesson.completed) view.signal(Feedback.STEP_COMPLETE)"),
  );
  const release = rail.slice(
    rail.indexOf("if (change.changedToUp())"),
    rail.indexOf("viewConfiguration.touchSlop"),
  );
  assert.ok(release.includes("if (progress > 0f)"));
  assert.ok(release.includes("if (slide.finished(x)) confirm()"));
  assert.ok(release.includes("else view.signal(Feedback.INCOMPLETE_SLIDE)"));
  for (const code of [host, player, lesson, rail]) {
    assert.equal(code.match(/view\.signal\(/gu)?.length, 1);
  }
  assert.doesNotMatch(await source(folder + "PaywallScene.kt"), /Feedback\.|\.signal\(/u);
});
