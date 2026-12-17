import { StyleSheet } from "react-native";
import { Colors, PALETTE } from "../../constants/theme/color";

const palette = Colors.light;
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: palette.background },
  content: {
    padding: 20,
    paddingBottom: 48,
    gap: 16,
    width: "100%",
    maxWidth: 580,
    alignSelf: "center",
  },
  heading: { fontSize: 25, lineHeight: 33, fontWeight: "700", color: palette.textPrimary },
  label: { fontSize: 15, fontWeight: "600", color: palette.textSecondary },
  photoHeading: { fontSize: 14, fontWeight: "700", color: palette.textPrimary },
  photoAdd: { backgroundColor: palette.surfaceElevated },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8, alignItems: "center" },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 20,
    backgroundColor: palette.surfaceElevated,
    borderWidth: 1,
    borderColor: PALETTE.gray300,
  },
  selected: {
    borderColor: PALETTE.green,
    backgroundColor: PALETTE.greenLight,
  },
  card: {
    backgroundColor: palette.surfaceElevated,
    padding: 20,
    borderRadius: 24,
    gap: 14,
  },
  badge: {
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 5,
    fontSize: 13,
    fontWeight: "700",
  },
  typeBadge: { backgroundColor: palette.surface, color: palette.textPrimary },
  activeBadge: {
    backgroundColor: PALETTE.greenLight,
    color: "#216442",
  },
  details: { borderRadius: 16, padding: 14, gap: 13, backgroundColor: palette.surface },
  detailRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  detailText: { flex: 1, gap: 3 },
  detailValue: { fontSize: 15, lineHeight: 22, fontWeight: "600", color: palette.textPrimary },
  description: { color: palette.textPrimary, fontSize: 16, lineHeight: 25 },
  text: { fontSize: 15, lineHeight: 23, color: palette.textSecondary },
  note: { fontSize: 13, lineHeight: 20, color: palette.textSecondary },
  error: { color: "#B42318", lineHeight: 22 },
});
const lightTheme = { palette, styles };

export function useLostTheme() {
  return lightTheme;
}
