// Draws a semantic icon from src/design/icons.ts: outline, the token stroke at every size (absolute), 22 px by default, coloured by
// the caller's text-role token. Decorative to assistive tech; the control that holds it carries the label.
import { View } from "react-native";

import { layout } from "@/src/design";
import { icons, type IconKey } from "@/src/design/icons";

export function Icon({ name, color, size = layout.iconSize, testID }: { name: IconKey; color: string; size?: number; testID?: string }) {
  const Glyph = icons[name];
  return (
    <View testID={testID} aria-hidden importantForAccessibility="no-hide-descendants" style={{ width: size, height: size }}>
      <Glyph size={size} color={color} strokeWidth={layout.iconStroke} absoluteStrokeWidth />
    </View>
  );
}
