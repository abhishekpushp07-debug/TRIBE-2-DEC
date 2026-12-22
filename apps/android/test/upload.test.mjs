import assert from "node:assert/strict";
import { test } from "node:test";
import { folder, source } from "./glass-source.ts";

const ring = await source(folder + "UploadRing.kt");

test("P006 the guide appends one offline upload with reversible controls", async () => {
  const guide = await source(folder + "DesignGuide.kt");
  assert.ok(guide.indexOf("UploadSample(direction)") > guide.indexOf("StateSample(direction)"));
  assert.equal(guide.match(/UploadSample\(direction\)/gu)?.length, 1);
  assert.ok(ring.includes("remember { mutableStateOf("));
  for (const action of ["pause()", "resume()", "confirm(next)", "progress = initial"]) {
    assert.ok(ring.includes(action), action);
  }
  const progress = await source(folder + "UploadProgress.kt");
  assert.ok(progress.includes("offset > confirmed"));
  assert.doesNotMatch(
    ring + progress,
    /rememberSaveable|LaunchedEffect|delay\(|[Tt]imer|[Aa]nimat|android\.net|java\.(io|net)|PhoneStore/u,
  );
});

test("P006 the ring exposes localized progress without starting a transfer", async () => {
  assert.ok(ring.includes("LiveRegionMode.Polite"));
  assert.ok(ring.includes("progressBarRangeInfo = ProgressBarRangeInfo("));
  assert.ok(ring.includes("stateDescription = "));
  assert.ok(ring.includes("contentDescription = "));
  assert.ok(ring.includes("drawCircle("));
  assert.ok(ring.includes("Glass.Warm"));
  assert.doesNotMatch(ring, /setProgress|\.pointerInput|maxLines|ellipsis|0x[\dA-F]{6}/iu);
  const en = await source("res/values/guide.xml");
  const hi = await source("res/values-hi/guide.xml");
  const actions = ["pause", "resume", "next", "restart"];
  const states = ["active", "paused", "complete"];
  for (const name of ["title", "amount", "percent", ...actions, ...states]) {
    const key = "upload_" + name;
    const pattern = new RegExp('<string name="' + key + '">([^<]+)</string>', "u");
    const a = en.match(pattern)?.[1];
    const b = hi.match(pattern)?.[1];
    assert.ok(a !== undefined, key);
    assert.ok(b !== undefined, key);
    if (name === "percent") assert.deepEqual([a, b], ["%1$d%%", "%1$d%%"]);
    else {
      assert.match(a, /[a-z]/iu, key);
      assert.match(b, /\p{Script=Devanagari}/u, key);
    }
    if (name === "amount") {
      for (const label of [a, b])
        assert.deepEqual(label.match(/%\d+\$d/gu)?.sort(), ["%1$d", "%2$d"]);
    }
    assert.ok(ring.includes("R.string." + key), key);
  }
});
