import { SEMANTIC } from "../../constants/theme/color";
import Ionicons from "@expo/vector-icons/Ionicons";
import { Pressable, StyleSheet, Text, View } from "react-native";

export const BLUE = "#608EFF";
export const CATEGORIES = ["전체", "일상", "질문", "심부름 후기"];
export const ME = "이동현";

export function Icon({ name, color = "#89909F", size = 20 }) {
  return <Ionicons name={name} size={size} color={color} />;
}
export function Action({
  onPress,
  onLongPress,
  label,
  accessibilityHint,
  accessibilityActions,
  onAccessibilityAction,
  children,
  style,
  disabled = false,
  selected,
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      aria-pressed={selected}
      accessibilityHint={accessibilityHint}
      accessibilityActions={accessibilityActions}
      onAccessibilityAction={onAccessibilityAction}
      accessibilityState={{
        disabled,
        ...(selected === undefined ? {} : { selected }),
      }}
      disabled={disabled}
      onPress={onPress}
      onLongPress={onLongPress}
      style={({ pressed }) => [styles.action, style, (pressed || disabled) && { opacity: 0.5 }]}
    >
      {children}
    </Pressable>
  );
}
export function Avatar({ name }) {
  return (
    <View style={[styles.avatar, { backgroundColor: name === ME ? "#E9EFFF" : "#EDF0E7" }]}>
      <Text style={styles.avatarText}>{name.slice(0, 1)}</Text>
    </View>
  );
}

export const styles = StyleSheet.create({
  action: {
    minWidth: 44,
    minHeight: 44,
    justifyContent: "center",
    alignItems: "center",
  },
  searchInput: {
    marginHorizontal: 22,
    marginBottom: 16,
    borderRadius: 14,
    backgroundColor: "white",
    padding: 14,
    fontSize: 14,
    color: "#20242C",
  },
  feed: { paddingHorizontal: 22, paddingBottom: 90 },
  bubble: {
    width: 58,
    height: 66,
    justifyContent: "center",
    alignItems: "center",
    transform: [{ rotate: "-12deg" }],
  },
  spark: {
    position: "absolute",
    top: -4,
    right: 0,
    transform: [{ rotate: "12deg" }],
  },
  filters: { flexDirection: "row", gap: 8, paddingVertical: 22 },
  chip: {
    paddingHorizontal: 17,
    paddingVertical: 10,
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "#E9ECF1",
  },
  chipActive: { backgroundColor: "#282B33", borderColor: "#282B33" },
  chipText: { color: "#7C8392", fontSize: 13, fontWeight: "600" },
  chipTextActive: { color: "white" },
  sectionTitle: { fontSize: 15, fontWeight: "700", color: "#292E39" },
  sort: { flexDirection: "row", gap: 5 },
  card: {
    borderRadius: 22,
    backgroundColor: "white",
    padding: 18,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "#EEEFF3",
    elevation: 1,
    shadowColor: "#26334D",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.035,
    shadowRadius: 9,
  },
  authorRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 16,
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { color: "#647259", fontSize: 14, fontWeight: "700" },
  name: { fontSize: 12, color: "#414653", fontWeight: "700" },
  time: { fontSize: 10, color: "#989EAA", marginTop: 3 },
  tag: {
    fontSize: 10,
    color: "#7A8398",
    backgroundColor: "#F2F4F8",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 7,
    overflow: "hidden",
  },
  reviewTag: { color: "#518A72", backgroundColor: "#ECF7EF" },
  postTitle: {
    fontSize: 15,
    lineHeight: 23,
    fontWeight: "700",
    color: "#2C313B",
    marginBottom: 7,
  },
  postBody: { fontSize: 12, lineHeight: 20, color: "#858B98" },
  stats: { flexDirection: "row", gap: 13, marginTop: 7 },
  stat: { flexDirection: "row", gap: 5 },
  meta: { fontSize: 11, color: "#8A91A0" },
  footer: {
    textAlign: "center",
    fontSize: 10,
    color: "#A1A7B2",
    marginVertical: 20,
  },
  empty: { paddingVertical: 50, alignItems: "center", gap: 12 },
  detailHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: SEMANTIC.background,
  },
  link: { color: BLUE, fontWeight: "700", fontSize: 14 },
  editor: { padding: 22, backgroundColor: SEMANTIC.background, flexGrow: 1 },
  identity: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "#F7F8FA",
    borderRadius: 16,
    padding: 14,
  },
  titleInput: {
    paddingVertical: 18,
    fontSize: 18,
    fontWeight: "700",
    borderBottomWidth: 1,
    borderBottomColor: "#ECEEF2",
    color: "#292E39",
  },
  bodyInput: {
    minHeight: 240,
    paddingVertical: 20,
    fontSize: 15,
    lineHeight: 26,
    color: "#414653",
  },
  counter: { textAlign: "right", fontSize: 11, color: "#999FAA" },
  editorNote: {
    fontSize: 11,
    lineHeight: 19,
    color: "#8A91A0",
    marginTop: 28,
  },
  detailContent: { padding: 24, flexGrow: 1, backgroundColor: SEMANTIC.background },
  detailTitle: {
    fontSize: 23,
    lineHeight: 33,
    fontWeight: "700",
    color: "#252B35",
    marginVertical: 8,
  },
  detailBody: {
    fontSize: 15,
    lineHeight: 27,
    color: "#606775",
    marginTop: 16,
    marginBottom: 24,
  },
  commentSection: {
    borderTopWidth: 1,
    borderTopColor: "#EEEFF3",
    marginTop: 20,
    paddingTop: 24,
  },
  comment: {
    flexDirection: "row",
    gap: 11,
    paddingVertical: 18,
    borderBottomWidth: 1,
    borderBottomColor: "#F3F4F6",
  },
  commentBody: {
    fontSize: 13,
    lineHeight: 22,
    color: "#626978",
    marginTop: 5,
  },
  noComments: { paddingVertical: 32, fontSize: 13, color: "#969CA7" },
  commentInputRow: {
    flexDirection: "row",
    alignItems: "center",
    padding: 12,
    gap: 10,
    backgroundColor: "#FFF",
    borderTopWidth: 1,
    borderTopColor: "#EEEFF3",
  },
  commentInput: {
    flex: 1,
    minHeight: 46,
    maxHeight: 110,
    backgroundColor: "#F5F6F8",
    borderRadius: 22,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 13,
    color: "#333",
  },
  sendButton: { backgroundColor: BLUE, borderRadius: 22 },
});
