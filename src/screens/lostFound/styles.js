import { StyleSheet } from "react-native";
import { Colors, PALETTE } from "../../constants/theme/color";
import { useColorScheme } from "../../hooks/useColorScheme";

function createLostStyles(palette) {
  const dark = palette === Colors.dark;
  const errorColor = dark ? palette.error : "#B42318";
  return StyleSheet.create({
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
      borderColor: dark ? palette.border : PALETTE.gray300,
    },
    selected: {
      borderColor: PALETTE.green,
      backgroundColor: dark ? palette.surface : PALETTE.greenLight,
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
      backgroundColor: dark ? "#194231" : PALETTE.greenLight,
      color: dark ? "#8EE6B5" : "#216442",
    },
    details: { borderRadius: 16, padding: 14, gap: 13, backgroundColor: palette.surface },
    detailRow: { flexDirection: "row", alignItems: "center", gap: 10 },
    detailText: { flex: 1, gap: 3 },
    detailValue: { fontSize: 15, lineHeight: 22, fontWeight: "600", color: palette.textPrimary },
    description: { color: palette.textPrimary, fontSize: 16, lineHeight: 25 },
    secondaryAction: {
      minHeight: 46,
      borderRadius: 16,
      backgroundColor: palette.surface,
      alignItems: "center",
      justifyContent: "center",
      padding: 12,
    },
    text: { fontSize: 15, lineHeight: 23, color: palette.textSecondary },
    note: { fontSize: 13, lineHeight: 20, color: palette.textSecondary },
    error: { color: errorColor, lineHeight: 22 },
    destructive: {
      alignItems: "center",
      padding: 14,
      borderRadius: 10,
      borderColor: errorColor,
      borderWidth: 1,
    },
  });
}

const lightTheme = { palette: Colors.light, styles: createLostStyles(Colors.light) };
const darkTheme = { palette: Colors.dark, styles: createLostStyles(Colors.dark) };

export function useLostTheme() {
  return useColorScheme() === "dark" ? darkTheme : lightTheme;
}
