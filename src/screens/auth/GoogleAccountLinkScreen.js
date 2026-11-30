import { SEMANTIC } from "../../constants/theme/color";
import { useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { FormField } from "../../components/auth/FormField";
import GoogleLoginButton from "../../components/auth/GoogleLoginButton";
import { ErrorText } from "../../components/auth/ErrorText";
import SubPageHeader from "../../components/mypage/SubPageHeader";
import { useCurrentUser } from "../../providers/CurrentUserProvider";
import { linkGoogleAccount } from "../../services/api/auth/auth";
import { getSession } from "../../services/session";

export default function GoogleAccountLinkScreen() {
  const { profile } = useCurrentUser();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [complete, setComplete] = useState(false);
  const [error, setError] = useState("");
  const pending = useRef(null);
  const active = useRef(false);
  useFocusEffect(
    useCallback(() => {
      active.current = Boolean(profile.id && profile.email);
      setPassword("");
      setBusy(false);
      setComplete(false);
      setError("");
      return () => {
        active.current = false;
        pending.current?.abort();
        pending.current = null;
        setPassword("");
      };
    }, [profile.id, profile.email])
  );

  async function connect(getIdToken) {
    if (!active.current || pending.current || !password || complete) return;
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    setError("");
    try {
      const owner = await getSession();
      if (!owner) throw new Error("다시 로그인한 뒤 연결해주세요.");
      if (controller.signal.aborted) return;
      const googleIdToken = await getIdToken(controller.signal);
      if (controller.signal.aborted || !googleIdToken) return;
      const current = await getSession();
      if (controller.signal.aborted) return;
      if (current?.identityRevision !== owner.identityRevision)
        throw new Error("로그인 계정이 변경되었습니다. 다시 시도해주세요.");
      await linkGoogleAccount(
        { currentPassword: password, googleIdToken },
        owner.accessToken,
        controller.signal
      );
      if (controller.signal.aborted) return;
      setPassword("");
      setComplete(true);
    } catch (failure) {
      if (!controller.signal.aborted)
        setError(failure.message || "Google 계정 연결에 실패했습니다. 다시 시도해주세요.");
    } finally {
      if (pending.current === controller) {
        pending.current = null;
        setBusy(false);
      }
    }
  }

  return (
    <SafeAreaView style={styles.page} edges={["top"]}>
      <SubPageHeader title="Google 계정 연결" />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.title}>다음부터 Google로 로그인하세요</Text>
        <Text style={styles.description}>
          현재 Haazy 비밀번호를 입력한 뒤, 아래 이메일과 같은 Google 계정을 선택해주세요.
        </Text>
        <Text style={styles.email}>{profile.email}</Text>
        <FormField
          label="현재 Haazy 비밀번호"
          accessibilityLabel="현재 Haazy 비밀번호"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          editable={!busy && !complete}
          placeholder="현재 비밀번호"
          maxLength={72}
        />
        <ErrorText message={error} />
        {complete ? (
          <Text accessibilityRole="alert" style={styles.success}>
            Google 계정을 연결했습니다. 다음 로그인부터 사용할 수 있습니다.
          </Text>
        ) : (
          <View style={styles.button}>
            <GoogleLoginButton
              forLinking
              onLogin={connect}
              disabled={busy || !password}
              loading={busy}
            />
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: SEMANTIC.background },
  content: { padding: 24, gap: 20, alignSelf: "center", width: "100%", maxWidth: 480 },
  title: { fontSize: 23, fontWeight: "700", color: "#111111" },
  description: { fontSize: 15, lineHeight: 24, color: "#525866" },
  email: { fontSize: 16, fontWeight: "600", color: "#111111" },
  button: { marginTop: 4 },
  success: { color: "#167044", fontSize: 16, lineHeight: 24 },
});
