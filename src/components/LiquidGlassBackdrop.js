import { Platform, StyleSheet } from "react-native";

let NativeGlass = null;
if (Platform.OS === "ios") {
  try {
    const { LiquidGlassView, isLiquidGlassSupported } = require("@callstack/liquid-glass");
    if (isLiquidGlassSupported) NativeGlass = LiquidGlassView;
  } catch {
    // Development clients built before the module was installed use the fallback.
  }
}

export const hasNativeLiquidGlass = Boolean(NativeGlass);

export default function LiquidGlassBackdrop({ style, effect = "regular", colorScheme = "light" }) {
  return NativeGlass ? (
    <NativeGlass
      pointerEvents="none"
      accessible={false}
      effect={effect}
      colorScheme={colorScheme}
      style={[StyleSheet.absoluteFill, style]}
    />
  ) : null;
}
