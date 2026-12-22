// The app's own sentence for every error code and for every reason of a drama that is gone, in English and Hindi. A code
// without its sentences stops the build. A sentence whose code the server does not have yet waits here unused.
import table from "../../packages/contracts/words/problems.json" with { type: "json" };

interface Sentence {
  readonly en: string;
  readonly hi: string;
}
type Table = Readonly<Record<string, Sentence>>;

const FROM = "packages/contracts/words/problems.json";
const APP = "apps/android/app/src/main";
const GONE = "GONE";
/** The policy package says `withdrawn` where the routes say `creator`. */
const REASONS: Readonly<Record<string, readonly string[]>> = { creator: ["creator", "withdrawn"] };

/** Each file by its path from the repository's root. */
export function writeWords(codes: readonly string[]): Map<string, string> {
  const sentences: Table = table.codes;
  const missing = codes.filter((code) => sentences[code] === undefined);
  if (missing.length > 0)
    throw new Error(`Write an English and a Hindi sentence in ${FROM} for ${missing.join(", ")}`);
  const strings = [
    ...pick(sentences, codes).map(
      ([code, said]) => [`problem_${code.toLowerCase()}`, said] as const,
    ),
    ...reasonsOf(codes).map(([reason, said]) => [`gone_${reason}`, said] as const),
  ];
  return new Map([
    [`${APP}/res/values/problems.xml`, resources(strings.map(([name, { en }]) => [name, en]))],
    [`${APP}/res/values-hi/problems.xml`, resources(strings.map(([name, { hi }]) => [name, hi]))],
    [`${APP}/kotlin/dev/tribe/app/shell/ProblemText.kt`, screenText(codes)],
  ]);
}

const pick = (from: Table, names: readonly string[]) =>
  Object.entries(from).filter(([name]) => names.includes(name));

const reasonsOf = (codes: readonly string[]) =>
  codes.includes(GONE) ? Object.entries<Sentence>(table.gone) : [];

function resources(strings: readonly (readonly [string, string])[]): string {
  const lines = strings.map(([name, sentence]) => {
    if (/['"&<>%@?\\\n]/u.test(sentence))
      throw new Error(`${FROM}: ${name} needs plain characters`);
    return `    <string name="${name}">${sentence}</string>\n`;
  });
  return `<!-- Generated from ${FROM} by npm run contract:gen. -->
<resources>
${lines.join("")}</resources>
`;
}

function screenText(codes: readonly string[]): string {
  const cases = codes.map((code) => {
    const text = code === GONE ? "goneText(reason)" : `R.string.problem_${code.toLowerCase()}`;
    return `    ProblemCode.${code} -> ${text}\n`;
  });
  const reasons = reasonsOf(codes).map(([reason]) => {
    const names = (REASONS[reason] ?? [reason]).map((name) => `"${name}"`);
    return `    ${names.join(", ")} -> R.string.gone_${reason}\n`;
  });
  const gone = `
/** Why a drama that was public once cannot be opened. */
@StringRes
private fun goneText(reason: String?): Int = when (reason) {
${reasons.join("")}    else -> R.string.problem_gone
}
`;
  return `// Generated from ${FROM} by npm run contract:gen.
package dev.tribe.app.shell

import androidx.annotation.StringRes
import dev.tribe.app.R
import dev.tribe.contracts.Answer
import dev.tribe.contracts.ProblemCode

/** The app's own sentence, in the language of the phone. The server's title is English and is never shown. */
@StringRes
internal fun Answer.Problem.text(): Int = when (code) {
${cases.join("")}    ProblemCode.UNKNOWN -> R.string.problem_generic
}
${reasons.length === 0 ? "" : gone}`;
}
