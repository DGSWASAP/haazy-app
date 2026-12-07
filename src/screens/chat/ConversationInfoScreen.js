import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import SubPageHeader from "../../components/mypage/SubPageHeader";
import { SEMANTIC } from "../../constants/theme/color";
import { ROUTES } from "../../routes/routes";
import { leaveChatRoom } from "../../services/api/chat/chatApi";

export default function ConversationInfoScreen({ conversationId }) {
  const router = useRouter();
  const scope = useRef(null);
  const [confirming, setConfirming] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [error, setError] = useState("");
  useFocusEffect(
    useCallback(() => {
      if (!conversationId) return;
      const controller = new AbortController();
      scope.current = { controller, leaving: false };
      setLeaving(false);
      setConfirming(false);
      setError("");
      return () => {
        controller.abort();
        scope.current = null;
      };
    }, [conversationId])
  );

  async function leave() {
    const current = scope.current;
    if (!current || current.leaving || !conversationId) return;
    const { signal } = current.controller;
    current.leaving = true;
    setLeaving(true);
    setError("");
    try {
      await leaveChatRoom(conversationId, undefined, signal);
      if (!signal.aborted) router.dismissTo(ROUTES.CHAT);
    } catch (failure) {
      if (!signal.aborted) {
        setError(
          [404, 405].includes(failure.status)
            ? "서버에서 채팅방 나가기를 처리할 수 없습니다."
            : failure.message || "채팅방에서 나가지 못했습니다. 다시 시도해주세요."
        );
      }
    } finally {
      current.leaving = false;
      if (!signal.aborted) setLeaving(false);
    }
  }

  return (
    <SafeAreaView edges={["bottom", "left", "right"]} style={styles.screen}>
      <SubPageHeader title="대화 정보" backDisabled={leaving} onBack={() => router.back()} />
      <View style={styles.section}>
        {confirming ? (
          <>
            <Text style={styles.prompt}>이 채팅방에서 나갈까요?</Text>
            <Pressable
              accessibilityRole="button"
              disabled={leaving}
              onPress={leave}
              style={styles.button}
            >
              <Text style={styles.danger}>{leaving ? "나가는 중…" : "나가기 확인"}</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              disabled={leaving}
              onPress={() => {
                setConfirming(false);
                setError("");
              }}
              style={styles.button}
            >
              <Text style={styles.cancel}>취소</Text>
            </Pressable>
          </>
        ) : (
          <Pressable
            accessibilityRole="button"
            disabled={!conversationId}
            onPress={() => setConfirming(true)}
            style={styles.button}
          >
            <Text style={styles.danger}>채팅방 나가기</Text>
          </Pressable>
        )}
        {error ? (
          <Text accessibilityRole="alert" style={styles.danger}>
            {error}
          </Text>
        ) : null}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: SEMANTIC.background },
  section: { marginHorizontal: 20, marginTop: 16, gap: 4 },
  prompt: { color: SEMANTIC.textPrimary, fontSize: 16, marginBottom: 8 },
  button: { justifyContent: "center", minHeight: 48 },
  danger: { color: "#B42318", fontSize: 16 },
  cancel: { color: SEMANTIC.textPrimary, fontSize: 16 },
});
