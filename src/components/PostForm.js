import { Alert, Platform, StyleSheet, Text, View } from "react-native";
import { SEMANTIC } from "../constants/theme/color";

export function PostFormField({ label, palette, children }) {
  return (
    <View style={postForm.field}>
      <Text style={[postForm.label, palette && { color: palette.textPrimary }]}>{label}</Text>
      {children}
    </View>
  );
}

export function showPostCreatedAlert(onConfirm) {
  const title = "작성 완료";
  const message = "게시물이 등록되었습니다.";
  if (Platform.OS === "web") {
    window.alert(`${title}\n${message}`);
    onConfirm();
    return;
  }
  Alert.alert(title, message, [{ text: "확인", onPress: onConfirm }]);
}

export const postForm = StyleSheet.create({
  flex: { flex: 1 },
  safeArea: { flex: 1, backgroundColor: SEMANTIC.background },
  scroll: { backgroundColor: SEMANTIC.background },
  header: {
    alignItems: "center",
    flexDirection: "row",
    height: 52,
    justifyContent: "space-between",
    paddingHorizontal: 12,
  },
  backButton: {
    alignItems: "center",
    flexDirection: "row",
    height: 44,
    width: 76,
  },
  backText: { color: "#202124", fontSize: 15 },
  headerTitle: {
    color: "#111",
    flex: 1,
    fontSize: 18,
    fontWeight: "700",
    textAlign: "center",
  },
  headerBalance: { width: 76 },
  content: {
    flexGrow: 1,
    paddingTop: 22,
    paddingBottom: 54,
    paddingHorizontal: 16,
    width: "100%",
    maxWidth: 600,
    alignSelf: "center",
  },
  photoPicker: { marginHorizontal: 12 },
  field: { marginBottom: 40 },
  label: {
    color: "#171717",
    fontSize: 18,
    fontWeight: "600",
    marginBottom: 12,
    marginHorizontal: 12,
  },
  input: {
    backgroundColor: "#fafafa",
    borderRadius: 24,
    color: "#222",
    justifyContent: "center",
    elevation: 3,
    fontSize: 18,
    minHeight: 62,
    includeFontPadding: false,
    paddingHorizontal: 24,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.14,
    shadowRadius: 6,
  },
  descriptionInput: {
    minHeight: 150,
    fontSize: 16,
    lineHeight: 21,
    paddingTop: 18,
    textAlignVertical: "top",
  },
  priceInput: { height: 58 },
  submitButton: {
    alignItems: "center",
    backgroundColor: "#426EC1",
    borderRadius: 28,
    elevation: 4,
    height: 56,
    justifyContent: "center",
    marginHorizontal: 48,
    marginTop: 20,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.18,
    shadowRadius: 4,
  },
  pressed: { opacity: 0.8 },
  submitText: { color: "#fff", fontSize: 17, fontWeight: "700" },
});
