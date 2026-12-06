// Create sheet (REQ-11, REQ-12, REQ-17, REQ-21). A native Modal over the current tab: nothing navigates, so the
// selected tab and its scroll position stay. Five types, each with the "Campus" stamp and "Not available yet";
// no row creates content. Drag the grabber/header down to dismiss (1:1 tracking, tribe-design §6); Close, Escape
// and Android Back are the tap and keyboard alternatives. Reduced motion: opacity only, no translate.
import { useEffect, useRef, type ComponentRef } from "react";
import { Modal, ScrollView, Text, View, useWindowDimensions } from "react-native";
import { GestureDetector, GestureHandlerRootView, usePanGesture } from "react-native-gesture-handler";
import Animated, { Easing, SlideInDown, useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { gutter, hairlineWidth, layout, motion, radius, space, type, useColors } from "@/src/design";
import { t, type StringKey } from "@/src/i18n";

import { AudienceStamp } from "./audience-stamp";
import { isKeyboardModality } from "./input-modality";
import { Icon } from "./icon";
import { TribePressable } from "./pressable";
import type { IconKey } from "@/src/design/icons";

export const createTypes: { id: string; labelKey: StringKey; icon: IconKey }[] = [
  { id: "post", labelKey: "create.post", icon: "post" },
  { id: "question", labelKey: "create.question", icon: "question" },
  { id: "event", labelKey: "create.event", icon: "event" },
  { id: "photo", labelKey: "create.photo", icon: "photo" },
  { id: "confession", labelKey: "create.confession", icon: "confession" },
];

const [x1, y1, x2, y2] = motion.sheet;
// The scrim fades (Modal "fade"); only the sheet itself slides, unless reduced motion is on.
const sheetEnter = SlideInDown.duration(motion.sheetEnter).easing(Easing.bezier(x1, y1, x2, y2));
const RUBBER = 32; // max upward give, px
const FLICK = 500; // px/s downward release velocity that dismisses regardless of distance

/** Dismiss distance: min(64 px, 15 % of the sheet height). */
export function dismissThreshold(sheetHeight: number) {
  "worklet";
  return Math.min(64, sheetHeight * 0.15);
}

export function CreateSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const { height } = useWindowDimensions();
  const closeRef = useRef<ComponentRef<typeof View>>(null);
  const drag = useSharedValue(0);
  const sheetH = useSharedValue(1);
  // Own pointer tracking: exact 1:1 from the press point, and a release velocity measured from the last moves
  // (the web pointer stream reports a low release velocity for short flicks).
  const startY = useSharedValue(0);
  const lastY = useSharedValue(0);
  const lastT = useSharedValue(0);
  const anchorY = useSharedValue(0);
  const anchorT = useSharedValue(0);
  useEffect(() => {
    if (visible) drag.set(0);
  }, [visible, drag]);
  const pan = usePanGesture({
    activeOffsetY: [-6, 6],
    onBegin: (e) => {
      "worklet";
      startY.set(e.absoluteY);
      lastY.set(0);
      lastT.set(Date.now());
      anchorY.set(0);
      anchorT.set(Date.now());
    },
    onUpdate: (e) => {
      "worklet";
      const dy = e.absoluteY - startY.get();
      const now = Date.now();
      // Velocity window: the anchor trails the newest sample by at most ~100 ms.
      if (now - anchorT.get() > 100) {
        anchorY.set(lastY.get());
        anchorT.set(lastT.get());
      }
      lastY.set(dy);
      lastT.set(now);
      // 1:1 downward; upward rubber-bands to at most RUBBER px.
      drag.set(dy >= 0 ? dy : -RUBBER * (1 - Math.exp(dy / RUBBER)));
    },
    onDeactivate: (e) => {
      "worklet";
      const held = Date.now() - lastT.get() > 120; // finger paused before release: no flick
      const span = lastT.get() - anchorT.get();
      const measured = span > 0 ? ((lastY.get() - anchorY.get()) / span) * 1000 : 0;
      const v = held ? 0 : Math.max(e.velocityY, measured);
      if (drag.get() > dismissThreshold(sheetH.get()) || (v > FLICK && drag.get() > 8)) {
        drag.set(withSpring(sheetH.get() + 48, { duration: 300, dampingRatio: 0.8, velocity: e.velocityY, overshootClamping: true }, (done) => {
          if (done) scheduleOnRN(onClose);
        }));
      } else {
        drag.set(withSpring(0, { duration: 400, dampingRatio: 0.8, velocity: e.velocityY }));
      }
    },
  });
  const dragStyle = useAnimatedStyle(() =>
    reduced
      ? { opacity: 1 - Math.min(0.6, Math.max(0, drag.get()) / sheetH.get()) }
      : { transform: [{ translateY: drag.get() }] },
  );
  // Keyboard users get focus moved into the sheet on open; the Modal returns it to Create on close.
  useEffect(() => {
    if (!visible || !isKeyboardModality()) return;
    const id = setTimeout(() => closeRef.current?.focus?.(), 60);
    return () => clearTimeout(id);
  }, [visible]);
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <GestureHandlerRootView style={{ flex: 1, justifyContent: "flex-end" }}>
        {/* Tap outside closes; not a focus stop (Close and Escape / Back are the accessible paths). */}
        <View
          testID="create-sheet-scrim"
          aria-hidden
          onStartShouldSetResponder={() => true}
          onResponderRelease={onClose}
          style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: c.scrim }}
        />
        <Animated.View
          entering={reduced ? undefined : sheetEnter}
          style={{ alignSelf: "center", width: "100%", maxWidth: 560, maxHeight: height - insets.top - space.l }}
        >
        <Animated.View
          testID="create-sheet"
          accessibilityViewIsModal
          aria-modal
          role="dialog"
          aria-label={t("create.title")}
          onLayout={(e) => { sheetH.set(Math.max(1, e.nativeEvent.layout.height)); }}
          style={[dragStyle, {
            flexShrink: 1,
            backgroundColor: c.surface,
            borderTopLeftRadius: radius.sheet,
            borderTopRightRadius: radius.sheet,
            paddingBottom: insets.bottom + space.m,
            borderCurve: "continuous",
          }]}
        >
          <GestureDetector gesture={pan}>
          <View testID="create-sheet-handle" style={{ cursor: "grab" } as object}>
          <View style={{ alignSelf: "center", width: 36, height: 4, borderRadius: radius.pill, backgroundColor: c.textMuted, opacity: 0.45, marginTop: space.s }} />
          <View style={{ flexDirection: "row", alignItems: "center", paddingLeft: gutter.form, paddingRight: space.s, paddingTop: space.xs }}>
            <View style={{ flex: 1, gap: space.xxs }}>
              <Text accessibilityRole="header" style={[type.title, { color: c.textPrimary }]} testID="create-sheet-title">{t("create.title")}</Text>
              <Text style={[type.meta, { color: c.textSecondary }]}>{t("create.subtitle")}</Text>
            </View>
            <TribePressable ref={closeRef} testID="create-sheet-close-button" label={t("action.close")} icon onPress={onClose} style={{ alignItems: "center", justifyContent: "center" }}>
              <Icon name="close" color={c.textPrimary} />
            </TribePressable>
          </View>
          </View>
          </GestureDetector>
          <ScrollView role="list" style={{ marginTop: space.s, flexShrink: 1 }} testID="create-sheet-list">
            {createTypes.map((x, i) => (
              <View
                key={x.id}
                testID={`create-type-${x.id}`}
                accessible
                role="listitem"
                aria-label={`${t(x.labelKey)}, ${t("audience.label")}: ${t("audience.campus")}, ${t("create.notYet")}`}
                aria-disabled
                style={{
                  minHeight: layout.sheetRow,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: space.m12,
                  paddingHorizontal: gutter.form,
                  paddingVertical: space.s,
                  borderTopWidth: i === 0 ? 0 : hairlineWidth,
                  borderTopColor: c.hairline,
                }}
              >
                <Icon name={x.icon} color={c.textSecondary} />
                <View style={{ flex: 1, gap: space.xs }}>
                  <Text style={[type.uiStrong, { color: c.textPrimary }]}>{t(x.labelKey)}</Text>
                  <AudienceStamp testID={`create-type-${x.id}-stamp`} />
                </View>
                <Text style={[type.meta, { color: c.textMuted, flexShrink: 1, textAlign: "right" }]} testID={`create-type-${x.id}-state`}>
                  {t("create.notYet")}
                </Text>
              </View>
            ))}
          </ScrollView>
        </Animated.View>
        </Animated.View>
      </GestureHandlerRootView>
    </Modal>
  );
}
