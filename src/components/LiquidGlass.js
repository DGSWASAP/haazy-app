import { Platform, StyleSheet, View } from "react-native";
import LiquidGlassBackdrop, { hasNativeLiquidGlass } from "./LiquidGlassBackdrop";

let NativeBlurView = null;
if (!hasNativeLiquidGlass && Platform.OS !== "android") {
  try {
    NativeBlurView = require("expo-blur").BlurView;
  } catch {
    // 이전 dev client에서도 반투명 유리 표면을 유지합니다.
  }
}

export default function LiquidGlass({
  children,
  style,
  intensity = 45,
  colorScheme = "light",
  accessibilityViewIsModal,
}) {
  const dark = colorScheme === "dark";
  return (
    <View
      accessibilityViewIsModal={accessibilityViewIsModal}
      style={[styles.surface, style, styles.corners]}
    >
      {hasNativeLiquidGlass ? (
        <LiquidGlassBackdrop colorScheme={colorScheme} style={styles.corners} />
      ) : (
        <>
          {NativeBlurView ? (
            <NativeBlurView
              pointerEvents="none"
              intensity={intensity}
              tint={colorScheme}
              style={StyleSheet.absoluteFill}
            />
          ) : null}
          <View
            pointerEvents="none"
            style={[
              StyleSheet.absoluteFill,
              styles.rim,
              dark ? styles.dark : styles.light,
              styles.corners,
            ]}
          />
        </>
      )}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  surface: { overflow: "hidden", boxShadow: "0 4px 16px rgba(0, 0, 0, 0.12)" },
  corners: { borderRadius: 24 },
  rim: { borderWidth: 1 },
  light: {
    backgroundColor: "rgba(255,255,255,0.72)",
    borderColor: "rgba(255,255,255,0.76)",
    borderTopColor: "rgba(255,255,255,0.96)",
  },
  dark: {
    backgroundColor: "rgba(28,28,30,0.76)",
    borderColor: "rgba(255,255,255,0.24)",
    borderTopColor: "rgba(255,255,255,0.42)",
  },
});
