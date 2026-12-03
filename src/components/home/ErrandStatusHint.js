import { useLayoutEffect, useRef, useState } from "react";
import { Animated, Easing, Platform, StyleSheet, Text, View } from "react-native";
import { SEMANTIC } from "../../constants/theme/color";
import { useReducedMotion } from "../GlassSelection";

const HIDDEN_SCALE = 0.5;
const BUBBLE_BACKGROUND = "#F7F7F7";

export default function ErrandStatusHint({ visible }) {
  const reduceMotion = useReducedMotion(true);
  const [scale] = useState(() => new Animated.Value(HIDDEN_SCALE));
  const previousVisible = useRef(false);

  useLayoutEffect(() => {
    const changed = previousVisible.current !== visible;
    previousVisible.current = visible;
    const target = visible ? 1 : HIDDEN_SCALE;
    if (reduceMotion) {
      scale.setValue(target);
      return;
    }
    if (!changed) return;
    const animation = Animated.timing(scale, {
      toValue: target,
      duration: 200,
      easing: visible ? Easing.out(Easing.back()) : Easing.in(Easing.back()),
      useNativeDriver: Platform.OS !== "web",
      isInteraction: false,
    });
    animation.start();
    return () => animation.stop();
  }, [reduceMotion, scale, visible]);

  return (
    <Animated.View
      pointerEvents="none"
      accessible={visible}
      accessibilityElementsHidden={!visible}
      importantForAccessibility={visible ? "yes" : "no-hide-descendants"}
      aria-hidden={!visible}
      accessibilityLabel="초록색 점은 모집 중, 노란색 점은 거래 협의 중이에요."
      style={[
        styles.bubble,
        {
          opacity: scale.interpolate({
            inputRange: [HIDDEN_SCALE, 1],
            outputRange: [0, 1],
            extrapolate: "clamp",
          }),
          transform: [{ scale }],
        },
      ]}
    >
      <Text style={styles.text}>
        <Text style={styles.recruiting}>●</Text>은 모집 중, <Text style={styles.matched}>●</Text>은
        거래 협의 중이에요.
      </Text>
      <View style={styles.tail} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  bubble: {
    position: "absolute",
    right: 0,
    bottom: "100%",
    marginBottom: 4,
    width: 166,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 24,
    backgroundColor: BUBBLE_BACKGROUND,
    borderWidth: 1,
    borderColor: SEMANTIC.surfaceElevated,
    boxShadow: "0 3px 12px rgba(0,0,0,0.16)",
    transformOrigin: "88% 100%",
  },
  text: { color: SEMANTIC.textSecondary, fontSize: 12, lineHeight: 18, textAlign: "center" },
  recruiting: { color: SEMANTIC.success },
  matched: { color: SEMANTIC.warning },
  tail: {
    position: "absolute",
    right: 11,
    top: "100%",
    width: 0,
    height: 0,
    borderLeftWidth: 8,
    borderRightWidth: 8,
    borderTopWidth: 10,
    borderLeftColor: "transparent",
    borderRightColor: "transparent",
    borderTopColor: BUBBLE_BACKGROUND,
  },
});
