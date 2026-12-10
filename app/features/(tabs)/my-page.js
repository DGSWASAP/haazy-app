import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ROUTES } from "../../../src/routes/routes";
import { clearSession, getAccessToken } from "../../../src/services/session";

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
  const insets = useSafeAreaInsets();
  const [signedIn, setSignedIn] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useFocusEffect(
    useCallback(() => {
      let active = true;
      setLoading(true);
      setError("");
      getAccessToken()
        .then(token => {
          if (active) setSignedIn(Boolean(token));
        })
        .catch(() => {
          if (active) {
            setSignedIn(false);
            setError("로그인 정보를 불러오지 못했습니다. 다시 로그인해주세요.");
          }
        })
        .finally(() => {
          if (active) setLoading(false);
        });
      return () => {
        active = false;
      };
    }, [])
  );

  async function logout() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await clearSession();
      setSignedIn(false);
      router.push(ROUTES.LOGIN);
    } catch {
      setError("로그아웃하지 못했습니다. 다시 시도해주세요.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <ScrollView contentContainerStyle={[styles.container, { paddingTop: insets.top + 12 }]}>
      <Text style={styles.eyebrow}>HAAZY · MY PAGE</Text>
      <Text accessibilityRole="header" style={styles.heading}>
        마이페이지
      </Text>
      <View style={styles.profile}>
        <View style={styles.avatar}>
          <Ionicons name="person-outline" size={32} color="#608EFF" />
        </View>
        <Text style={styles.profileTitle}>
          {loading
            ? "나의 공간을 불러오는 중"
            : signedIn
              ? "나의 학교 생활"
              : "로그인하고 시작해요"}
        </Text>
        <Text style={styles.description}>
          {signedIn
            ? "친구들과 나눈 이야기와 대신한 일을 확인해보세요."
            : "학교 친구들과 이야기를 나누고, 서로의 일을 도와요."}
        </Text>
        {!loading && !signedIn && (
          <View style={styles.authActions}>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push(ROUTES.LOGIN)}
              style={styles.loginButton}
            >
              <Text style={styles.loginLabel}>로그인</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push(ROUTES.EMAIL_VERIFICATION)}
              style={styles.signupButton}
            >
              <Text style={styles.signupLabel}>회원가입</Text>
            </Pressable>
          </View>
        )}
      </View>
      {error ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      ) : null}
      <View style={styles.menus}>
        <MenuItem
          icon="document-text-outline"
          title="커뮤니티"
          description="우리 학교 이야기 둘러보기"
          onPress={() => router.navigate(ROUTES.HOME)}
        />
        <MenuItem
          icon="checkmark-circle-outline"
          title="대신해요"
          description="친구와 도움을 주고받는 공간 · 준비 중"
          onPress={() => router.navigate(ROUTES.ERRANDS)}
        />
      </View>
      {signedIn && (
        <Pressable
          accessibilityRole="button"
          disabled={busy}
          onPress={logout}
          style={styles.logout}
        >
          <Text style={styles.logoutLabel}>{busy ? "로그아웃 중…" : "로그아웃"}</Text>
        </Pressable>
      )}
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
  eyebrow: { color: "#8A91A0", fontSize: 10, fontWeight: "700", letterSpacing: 1.5 },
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
