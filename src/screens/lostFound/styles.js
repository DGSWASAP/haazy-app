import { StyleSheet } from "react-native";
import { Colors, PALETTE } from "../../constants/theme/color";
import { useColorScheme } from "../../hooks/useColorScheme";

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#F7F8FA" },
  content: {
    padding: 20,
    paddingBottom: 48,
    gap: 16,
    width: "100%",
    maxWidth: 580,
    alignSelf: "center",
  },
  heading: { fontSize: 23, fontWeight: "700", color: "#111111" },
  label: { fontSize: 15, fontWeight: "600", color: "#334155" },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8, alignItems: "center" },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 20,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#CBD5E1",
  },
  selected: { borderColor: PALETTE.green, backgroundColor: PALETTE.greenLight },
  card: { backgroundColor: "#FFFFFF", padding: 18, borderRadius: 16, gap: 12, marginBottom: 12 },
  title: { fontSize: 19, fontWeight: "600", color: "#111111" },
  text: { fontSize: 15, lineHeight: 23, color: "#334155" },
  note: { fontSize: 13, lineHeight: 20, color: "#64748B" },
  error: { color: "#B42318", lineHeight: 22 },
  destructive: {
    alignItems: "center",
    padding: 14,
    borderRadius: 10,
    borderColor: "#B42318",
    borderWidth: 1,
  },
});

export function useLostStyles() {
  const scheme = useColorScheme();
  if (scheme !== "dark") return styles;
  const colors = Colors.dark;
  return {
    ...styles,
    screen: [styles.screen, { backgroundColor: colors.background }],
    card: [styles.card, { backgroundColor: colors.surfaceElevated }],
    chip: [styles.chip, { backgroundColor: colors.surfaceElevated, borderColor: colors.border }],
    selected: [styles.selected, { backgroundColor: colors.surface }],
    heading: [styles.heading, { color: colors.textPrimary }],
    title: [styles.title, { color: colors.textPrimary }],
    label: [styles.label, { color: colors.textPrimary }],
    text: [styles.text, { color: colors.textPrimary }],
    note: [styles.note, { color: colors.textSecondary }],
    error: [styles.error, { color: colors.error }],
    destructive: [styles.destructive, { borderColor: colors.error }],
  };
}
