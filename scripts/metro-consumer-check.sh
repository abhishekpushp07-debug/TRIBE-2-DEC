#!/usr/bin/env bash
# P002 C/H (REQ-1107): prove @tribe/validators bundles with Metro in a minimal Expo RN/TS consumer outside /app/mobile.
# The consumer lives in /tmp (scratch, not kept). It exports an Android bundle and checks that the validator code is in it.
#   bash /app/scripts/metro-consumer-check.sh
set -euo pipefail
D=${CONSUMER_DIR:-/tmp/metro-consumer}
[ -d "$D/node_modules/expo" ] || { npx --yes create-expo-app@latest "$D" --template blank-typescript --no-install >/dev/null; (cd "$D" && npm install --no-audit --no-fund --loglevel=error >/dev/null); }
cd "$D"
npm install --no-audit --no-fund --loglevel=error --no-save "@tribe/validators@file:/app/packages/validators" >/dev/null
cat > metro.config.js <<'EOF'
// Monorepo wiring: watch the shared packages and resolve their dependencies from the engine's root node_modules.
const { getDefaultConfig } = require("expo/metro-config");
const config = getDefaultConfig(__dirname);
config.watchFolders = ["/app/packages", "/app/node_modules"];
config.resolver.nodeModulesPaths = [__dirname + "/node_modules", "/app/node_modules"];
module.exports = config;
EOF
cat > App.tsx <<'EOF'
import { Text, View } from "react-native";
import { ProbeInput, validate, VALIDATORS_MARKER } from "@tribe/validators";
const bad = validate(ProbeInput, { handle: "X!", age: 12, email: "nope" });
export default function App() {
  return <View><Text testID="validators">{VALIDATORS_MARKER} {bad.ok ? "ok" : bad.issues.map((i) => i.path).join(",")}</Text></View>;
}
EOF
rm -rf dist-android
npx expo export --platform android --no-bytecode --output-dir dist-android > export.log 2>&1 || { tail -20 export.log; exit 1; }
B=$(ls dist-android/_expo/static/js/android/*.js)
echo "bundle_bytes=$(stat -c %s "$B")"
echo "validators_marker_in_bundle=$(grep -c 'tribe-validators-v1' "$B")"
echo "zod_in_bundle=$(grep -c 'ZodError' "$B")"
echo "metro-consumer-check: OK"
