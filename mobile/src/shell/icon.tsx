// One outline icon set at one size and stroke, coloured by text role: SF Symbols on iOS, Material Symbols
// (outlined, weight 400) on Android and web, both through expo-symbols. Icons are decorative to assistive
// tech; the control that holds one carries the label.
import { SymbolView, type SFSymbol, type AndroidSymbol } from "expo-symbols";

import { layout } from "@/src/design";

import type { IconName } from "./registry";

export function Icon({ name, color, size = layout.iconSize, testID }: { name: IconName; color: string; size?: number; testID?: string }) {
  return (
    <SymbolView
      name={{ ios: name.ios as SFSymbol, android: name.android as AndroidSymbol, web: name.web as AndroidSymbol }}
      tintColor={color}
      size={size}
      weight="regular"
      testID={testID}
      accessible={false}
      importantForAccessibility="no-hide-descendants"
    />
  );
}
