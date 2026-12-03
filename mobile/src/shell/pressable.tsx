// The shell's one pressable: press-in feedback (scale 0.97, icons 0.92, 120 ms ease-out), a visible focus ring on
// web keyboard focus, 44 pt minimum target, and an accessibility label + role from the caller.
import type { ComponentRef, Ref } from "react";
import { Pressable, type PressableProps, type StyleProp, type View, type ViewStyle } from "react-native";

import { layout, motion, useColors } from "@/src/design";

import { useKeyboardModality } from "./input-modality";

const WEB = process.env.EXPO_OS === "web";
const webTransition = WEB
  ? ({ transitionProperty: "transform", transitionDuration: `${motion.press}ms`, transitionTimingFunction: `cubic-bezier(${motion.easeOut.join(",")})` } as ViewStyle)
  : null;

type Props = Omit<PressableProps, "style"> & {
  label: string;
  role?: "button" | "tab" | "link";
  icon?: boolean;
  style?: StyleProp<ViewStyle>;
  focusRadius?: number;
  selected?: boolean;
  ref?: Ref<ComponentRef<typeof View>>;
};

export function TribePressable({ label, role = "button", icon = false, style, focusRadius = 8, disabled, selected, ...rest }: Props) {
  const c = useColors();
  const keyboard = useKeyboardModality();
  return (
    <Pressable
      aria-label={label}
      role={role}
      aria-disabled={disabled ? true : undefined}
      aria-selected={role === "tab" ? !!selected : undefined}
      disabled={disabled}
      hitSlop={8}
      pressRetentionOffset={16}
      {...rest}
      style={(state) => {
        const { pressed } = state;
        const focused = (state as { focused?: boolean }).focused;
        return [
          { minWidth: layout.target, minHeight: layout.target, borderRadius: focusRadius },
          webTransition,
          pressed && !disabled ? { transform: [{ scale: icon ? motion.iconPressScale : motion.pressScale }] } : null,
          WEB && focused && keyboard ? ({ outlineColor: c.focusRing, outlineStyle: "solid", outlineWidth: 2, outlineOffset: -2 } as ViewStyle) : null,
          // After pointer input no ring at all, including the browser default on programmatic focus.
          WEB && !(focused && keyboard) ? ({ outlineStyle: "none" } as unknown as ViewStyle) : null,
          style,
        ];
      }}
    />
  );
}
