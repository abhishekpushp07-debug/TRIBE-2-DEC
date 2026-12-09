#!/usr/bin/env bash
# The lab's draft ESLint config (draft/) on the planted TS and JS cases (planted/ts) and the agent-pattern files (planted/agent),
# checked by the lab's tools/check.mjs and tools/badok.mjs; writes only to a mktemp -d folder.
# Needs N24 (Node 24) and NM: a node_modules with eslint 10.16.0, @eslint/js 10.0.1, typescript-eslint 8.75.0, typescript 5.9.3,
# eslint-plugin-sonarjs 4.2.3, eslint-plugin-unicorn 80.0.0, eslint-plugin-import-x 4.19.0, globals 17.15.0 and @types/node.
set -u
H=$(cd "$(dirname "$0")/.." && pwd)
W=$(mktemp -d) && cd "$W" || exit 1
PATH="$(dirname "$N24"):$PATH"
export PATH
run() { printf '\n$ %s\n' "$1"; bash -c "$1" 2>&1; printf '[exit %s]\n' "$?"; }
cp -r "$H/draft/." . && ln -s "$NM" node_modules && mkdir zz-synth && cp -r "$H/planted/ts" zz-synth/planted && cp -r "$H/planted/agent" zz-synth/agent
cp "$H/tools/badok.mjs" "$H/tools/expected.json" .
# The lab's inputs name its own folders (masked as <scratch>); point them at this copy.
sed -i "s#<scratch>/lintlab/verify-agent/node_modules/@types#$NM/@types#" zz-synth/agent/tsconfig.json
sed -e "s#<scratch>/lintlab/wt/#$W/#" -e "s#<scratch>/lintlab/synth/expected.json#$W/expected.json#" "$H/tools/check.mjs" > check.mjs

run 'node --version; node -p "[\"eslint\", \"@eslint/js\", \"typescript-eslint\", \"typescript\", \"eslint-plugin-sonarjs\", \"eslint-plugin-unicorn\", \"eslint-plugin-import-x\", \"globals\"].map((p) => p + \"@\" + require(\"./node_modules/\" + p + \"/package.json\").version).join(\" \")"'
echo; echo "== 1. The TS and JS planted cases: every expected rule fires (FIRED and ABSENT-OK lines left out)"
run 'node node_modules/eslint/bin/eslint.js -f json -o planted.json zz-synth/planted'
run "node check.mjs planted.json | grep -v -e '^FIRED ' -e '^ABSENT-OK '"
echo; echo "== 2. The agent-pattern files: each *.bad.* file must get a finding, each *.ok.* file none"
run 'node node_modules/eslint/bin/eslint.js -f json -o agent.json zz-synth/agent/ts'
run "node badok.mjs agent.json | grep -c '^BAD-CAUGHT '"
run "node badok.mjs agent.json | grep -v -e '^BAD-CAUGHT ' -e '^OK-CLEAN '"
echo; echo "== 3. Bad files caught by a rule the entry drops, with the rules that still catch them"
run 'node -e '\''
const drop = new Set(["sonarjs/cognitive-complexity", "max-statements", "unicorn/max-nested-calls"]);
let only = 0;
for (const f of require("./agent.json")) {
  const name = f.filePath.replace(/.*\/agent\/ts\//, ""); if (!/\.bad\./.test(name)) continue;
  const ids = [...new Set(f.messages.map((m) => m.ruleId ?? "(no rule id)"))], hit = ids.filter((r) => drop.has(r));
  if (!hit.length) continue; const rest = ids.filter((r) => !drop.has(r)); if (!rest.length) only++;
  console.log(name, "dropped:", hit.join(","), "still caught by:", rest.join(",") || "nothing");
}
console.log("bad files caught only by a dropped rule:", only);'\'''
echo; echo "== 4. The one TS miss that tsc covers: unreachable code under allowUnreachableCode false"
run 'node node_modules/typescript/bin/tsc --noEmit --strict --allowUnreachableCode false --target es2022 --module nodenext zz-synth/agent/ts/t44-unreachable.bad.ts'
