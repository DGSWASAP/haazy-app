import Ionicons from "@expo/vector-icons/Ionicons";
import { ActivityIndicator, Pressable, StyleSheet } from "react-native";

export function AddPhotoTile({ busy, onPress, style }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="사진 추가"
      accessibilityState={{ busy, disabled: busy }}
      disabled={busy}
      onPress={onPress}
      style={[photoTileStyles.tile, photoTileStyles.add, style]}
    >
      {busy ? (
        <ActivityIndicator color="#6395F8" />
      ) : (
        <Ionicons name="add" size={26} color="#6395F8" accessible={false} />
      )}
    </Pressable>
  );
}

export const photoTileStyles = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  cell: { position: "relative" },
  tile: { width: 72, height: 72, borderRadius: 14, overflow: "hidden" },
  add: {
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: "#9DB7EA",
    backgroundColor: "#FFFFFF",
  },
  remove: {
    position: "absolute",
    top: 4,
    right: 4,
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    paddingHorizontal: 4,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.55)",
  },
});
