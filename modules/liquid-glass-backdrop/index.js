import { Platform } from "react-native";
import { requireNativeViewManager } from "expo-modules-core";

const NativeLiquidGlassBackdrop = Platform.OS === "android"
  ? requireNativeViewManager("HaazyLiquidGlassBackdrop")
  : () => null;

export default function LiquidGlassBackdrop(props) {
  return <NativeLiquidGlassBackdrop {...props} />;
}
