import { useEffect } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useIsFocused } from "@react-navigation/native";
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";
import LiquidGlassBackdrop from "../../modules/liquid-glass-backdrop";
import { HomeGlyph, MatchGlyph } from "./FigmaIcons";

const WIDTH = 120;
const HEIGHT = 45;
const PILL_WIDTH = 57;
const PILL_LEFT = 3;
const PILL_TRAVEL = 57;
let lastFocusedMode = "home";

export default function HomeMatchSwitch({
  active = "home",
  theme = "light",
  onHome,
  onMatch,
  scale = 1,
}) {
  const isMatch = active === "match";
  const isDark = theme === "dark";
  const isFocused = useIsFocused();
  const s = value => value * scale;
  const pillOffset = useSharedValue(lastFocusedMode === "match" ? s(PILL_TRAVEL) : 0);

  useEffect(() => {
    if (!isFocused) return;
    const previousOffset = lastFocusedMode === "match" ? PILL_TRAVEL * scale : 0;
    const targetOffset = isMatch ? PILL_TRAVEL * scale : 0;
    pillOffset.value = previousOffset;
    if (lastFocusedMode !== active) {
      pillOffset.value = withSpring(targetOffset, {
        damping: 22,
        stiffness: 240,
        mass: 0.68,
        overshootClamping: true,
      });
    }
    lastFocusedMode = active;
  }, [active, isFocused, isMatch, pillOffset, scale]);

  const pillStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: pillOffset.value }],
  }));
  const inactiveColor = isDark ? "#BEBEBE" : "#BEBEBE";

  return (
    <View
      collapsable={false}
      style={[
        styles.root,
        {
          width: s(WIDTH),
          height: s(HEIGHT),
          borderRadius: s(23),
          backgroundColor: isDark ? "#233648" : "#E8E8E8",
        },
      ]}
    >
      {isDark ? (
        <LiquidGlassBackdrop
          pointerEvents="none"
          cornerRadius={s(23)}
          glassOpacity={0.18}
          tintOpacity={0.01}
          blurRadius={0}
          lensSize={1}
          lensDepth={1}
          refreshKey={`${theme}:${active}`}
          style={StyleSheet.absoluteFill}
        />
      ) : null}

      <Animated.View
        collapsable={false}
        pointerEvents="none"
        style={[
          styles.activePill,
          {
            left: s(PILL_LEFT),
            top: s(3),
            width: s(PILL_WIDTH),
            height: s(39),
            borderRadius: s(20),
          },
          pillStyle,
        ]}
      />

      <View pointerEvents="none" style={[styles.glyphSlot, { left: s(7), top: s(3), width: s(49), height: s(39) }]}>
        <HomeGlyph size={s(22)} color={isMatch ? inactiveColor : "#111111"} />
      </View>
      <View pointerEvents="none" style={[styles.glyphSlot, { left: s(68), top: s(3), width: s(47), height: s(39) }]}>
        <MatchGlyph width={s(21.75)} height={s(28)} color={isMatch ? "#111111" : inactiveColor} />
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="홈으로 이동"
        accessibilityState={{ selected: !isMatch }}
        onPress={onHome}
        style={[styles.hitArea, { left: 0, width: s(60), height: s(HEIGHT) }]}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="랜덤 매칭으로 이동"
        accessibilityState={{ selected: isMatch }}
        onPress={onMatch}
        style={[styles.hitArea, { left: s(60), width: s(60), height: s(HEIGHT) }]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    position: "relative",
    overflow: "hidden",
    justifyContent: "center",
    borderWidth: 0,
  },
  activePill: {
    position: "absolute",
    overflow: "hidden",
    backgroundColor: "#FFFFFF",
    borderWidth: 0,
    elevation: 0,
  },
  glyphSlot: {
    position: "absolute",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  hitArea: {
    position: "absolute",
    top: 0,
    zIndex: 10,
  },
});
