import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { ROUTES } from "../../../src/routes/routes";
import { clearSession } from "../../../src/services/session";

function MenuItem({ icon, title, description, onPress }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={onPress}
      style={({ pressed }) => [styles.menuItem, pressed && styles.pressed]}
    >
      <View style={styles.menuIcon}>
        <Ionicons name={icon} size={23} color="#293447" />
      </View>
      <View style={styles.menuCopy}>
        <Text style={styles.menuTitle}>{title}</Text>
        <Text style={styles.menuDescription}>{description}</Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color="#858B98" />
    </Pressable>
  );
}

export default function MyPage() {
  const router = useRouter();
  const [signedIn, setSignedIn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function logout() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await clearSession();
      setSignedIn(false);
      router.replace(ROUTES.LOGIN);
    } catch {
      setError("로그아웃하지 못했습니다. 다시 시도해주세요.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.eyebrow}>HAAZY · MY PAGE</Text>
      <Text accessibilityRole="header" style={styles.heading}>
        마이페이지
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    padding: 24,
    backgroundColor: "#F7F8FA",
    width: "100%",
    maxWidth: 600,
    alignSelf: "center",
  },
  eyebrow: { color: "#8A91A0", fontSize: 10, fontWeight: "700", letterSpacing: 1.5, marginTop: 12 },
  heading: { color: "#20242D", fontSize: 30, fontWeight: "800", marginTop: 8, marginBottom: 24 },
  profile: {
    backgroundColor: "#FFFFFF",
    borderRadius: 28,
    borderWidth: 2,
    borderColor: "#608EFF",
    padding: 24,
    alignItems: "center",
  },
  avatar: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: "#EAF0FF",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  profileTitle: { color: "#20242D", fontSize: 21, fontWeight: "700", textAlign: "center" },
  description: {
    color: "#858B98",
    fontSize: 13,
    lineHeight: 21,
    textAlign: "center",
    marginTop: 8,
  },
  authActions: { flexDirection: "row", gap: 10, marginTop: 22, width: "100%" },
  loginButton: {
    flex: 1,
    minHeight: 44,
    borderRadius: 22,
    backgroundColor: "#303030",
    alignItems: "center",
    justifyContent: "center",
  },
  loginLabel: { color: "#FFFFFF", fontSize: 14, fontWeight: "700" },
  signupButton: {
    flex: 1,
    minHeight: 44,
    borderRadius: 22,
    backgroundColor: "#EAF0FF",
    alignItems: "center",
    justifyContent: "center",
  },
  signupLabel: { color: "#4776E5", fontSize: 14, fontWeight: "700" },
  menus: { gap: 16, marginTop: 24 },
  menuItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    backgroundColor: "#FFFFFF",
    padding: 18,
    borderRadius: 26,
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  menuIcon: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: "#E2EAFC",
    alignItems: "center",
    justifyContent: "center",
  },
  menuCopy: { flex: 1 },
  menuTitle: { color: "#20242D", fontSize: 14, fontWeight: "600" },
  menuDescription: { color: "#858B98", fontSize: 12, lineHeight: 18, marginTop: 4 },
  logout: { minHeight: 44, justifyContent: "center", alignItems: "center", marginTop: 22 },
  logoutLabel: { color: "#858B98", fontSize: 13 },
  pressed: { opacity: 0.65 },
  error: { color: "#B43C3C", marginTop: 16, fontSize: 13 },
});
