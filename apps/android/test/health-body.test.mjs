import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

const file = new URL("../app/src/main/kotlin/dev/tribe/app/shell/HealthBody.kt", import.meta.url);
const body = await readFile(file, "utf8").catch((/** @type {unknown} */ error) => {
  if (error instanceof Error && "code" in error && error.code === "ENOENT") return "";
  throw error;
});

test("P006 health bodies require a bounded strict UTF-8 document", () => {
  const cap = body.indexOf("if (bytes.size > 16 * 1024) return emptyMap()");
  const decode = body.indexOf("bytes.decodeToString(throwOnInvalidSequence = true)");
  assert.ok(cap > 0 && decode > cap);
  assert.ok(body.includes("catch (_: IOException)"));
  assert.doesNotMatch(body, /Log\.|print\(|println\(|\.isLenient\s*=\s*true/u);
});

test("P006 health bodies reject repeated keys and trailing values", () => {
  assert.match(body, /beginObject\(\)[\s\S]*while \(hasNext\(\)\)/u);
  assert.match(body, /val name = nextName\(\)\s+if \(name in fields\) return emptyMap\(\)/u);
  assert.match(
    body,
    /endObject\(\)\s+return if \(peek\(\) == JsonToken.END_DOCUMENT\) fields else emptyMap\(\)/u,
  );
});

test("P006 health fields preserve primitive types and extension presence", () => {
  assert.ok(body.includes("fields[name] = when (peek())"));
  const tokens = body
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.startsWith("JsonToken."));
  assert.deepEqual(tokens, [
    "JsonToken.STRING -> nextString()",
    "JsonToken.NUMBER -> nextString().toIntOrNull()",
    "JsonToken.BOOLEAN -> nextBoolean()",
  ]);
  assert.match(body, /else -> \{\s+skipValue\(\)\s+null/u);
  assert.doesNotMatch(body, /nextInt\(|nextDouble\(|HealthResult|DB_UNAVAILABLE|api\/health/u);
});

test("P006 health bodies reject Android mixed-case literal coercion", () => {
  assert.ok(body.includes("if (!validLiterals(text)) return emptyMap()"));
  assert.ok(body.includes("in 'A'..'Z'"));
  assert.ok(body.includes("text.getOrNull(i - 1)"));
  assert.ok(body.includes("quoted = !quoted"));
});

test("P006 health bodies check fractional syntax inside skipped values", () => {
  assert.ok(body.includes("c == '.' ->"));
  assert.ok(body.includes("text.getOrNull(i + 1) ?: return false"));
  assert.ok(body.includes("if (next !in '0'..'9') return false"));
});

test("P006 health bodies reject nonstandard digits in Unicode escapes", () => {
  assert.ok(body.includes("if (c == 'u' && !hexEscape(text, i)) return false"));
  assert.ok(body.includes("for (offset in 1..4)"));
  assert.ok(body.includes("text.getOrNull(i + offset) ?: return false"));
  assert.ok(body.includes("digit !in '0'..'9' && digit !in 'a'..'f' && digit !in 'A'..'F'"));
});
