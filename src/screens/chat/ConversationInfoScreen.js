import { SEMANTIC } from "../../constants/theme/color";
import BackIcon from "../../components/BackIcon";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { useCallback, useRef, useState } from "react";
import useForegroundEffect from "../../hooks/useForegroundEffect";
import ChatManagementForm from "./ChatManagementForm";
import { getChatRoom } from "../../services/api/chat/chatApi";

export default function ConversationInfoScreen({ conversationId }) {
  const router = useRouter();
  const [room, setRoom] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const pending = useRef(null),
    active = useRef(false);
  const load = useCallback(async () => {
    if (!active.current) return;
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    setLoading(true);
    setError("");
    try {
      const data = await getChatRoom(conversationId, undefined, controller.signal);
      if (!controller.signal.aborted) setRoom(data);
    } catch (error) {
      if (!controller.signal.aborted) setError(error.message || "대화 정보를 불러오지 못했습니다.");
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [conversationId]);
  useForegroundEffect(
    useCallback(() => {
      active.current = true;
      setRoom(null);
      load();
      return () => {
        active.current = false;
        pending.current?.abort();
      };
    }, [load])
  );
  const conversationName = room?.name || "채팅방";
  const initial = conversationName[0];

  return (
    <SafeAreaView edges={["bottom", "left", "right"]} style={styles.safeArea}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="뒤로 가기"
          hitSlop={12}
          onPress={() => router.back()}
          style={styles.backButton}
        >
          <BackIcon />
        </Pressable>
        <Text style={styles.headerTitle}>대화 정보</Text>
        <View style={styles.backButton} />
      </View>
      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
      >
        <View style={styles.profile}>
          <View style={[styles.avatar, styles.avatarFallback]}>
            <Text style={styles.initial}>{initial}</Text>
          </View>
          <Text style={styles.name}>{conversationName}</Text>
          <Text style={styles.note}>상대 프로필 정보는 준비 중입니다.</Text>
        </View>
        <View style={styles.section}>
          {loading ? (
            <Text>대화 정보를 불러오는 중...</Text>
          ) : error ? (
            <Pressable accessibilityRole="button" onPress={load}>
              <Text accessibilityRole="alert">{error} 다시 시도</Text>
            </Pressable>
          ) : (
            <View>
              <Text style={styles.item}>
                {room?.participants
                  ? `참여자 ${room.participants.length}명`
                  : "참여자 정보를 확인할 수 없습니다."}
              </Text>
              {room?.participants?.map(email => (
                <Text key={email} style={styles.participant}>
                  {email}
                </Text>
              ))}
              {room && <ChatManagementForm key={room.id} room={room} onSuccess={setRoom} />}
            </View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingBottom: 40 },
  participant: { color: "#444444", fontSize: 15, marginBottom: 10 },
  safeArea: { flex: 1, backgroundColor: SEMANTIC.background },
  header: {
    height: 56,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  backButton: { width: 36, height: 40, alignItems: "center", justifyContent: "center" },
  headerTitle: { color: "#111111", fontSize: 17, fontWeight: "700" },
  profile: { alignItems: "center", paddingTop: 12, paddingBottom: 38 },
  avatar: { width: 96, height: 96, borderRadius: 48, marginBottom: 16, backgroundColor: "#D1D1D6" },
  avatarFallback: { alignItems: "center", justifyContent: "center" },
  initial: { color: "#FFFFFF", fontSize: 36, fontWeight: "700" },
  name: { color: "#111111", fontSize: 24, fontWeight: "700" },
  note: { marginTop: 8, color: "#777777", fontSize: 14, textAlign: "center" },
  section: {
    marginHorizontal: 20,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "#D8D8D8",
    paddingTop: 18,
  },
  sectionTitle: { color: "#777777", fontSize: 13, fontWeight: "600", marginBottom: 8 },
  item: { color: "#222222", fontSize: 17, paddingVertical: 15 },
});
