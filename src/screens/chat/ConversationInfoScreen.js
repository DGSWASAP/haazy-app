import { SEMANTIC } from "../../constants/theme/color";
import { Ionicons } from "@expo/vector-icons";
import BackIcon from "../../components/BackIcon";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { useCallback, useRef, useState } from "react";
import useForegroundEffect from "../../hooks/useForegroundEffect";
import ChatManagementForm from "./ChatManagementForm";
import { getChatRoom } from "../../services/api/chat/chatApi";
import ProfileAvatar from "../../components/mypage/ProfileAvatar";
import MemberActions from "../../components/community/MemberActions";
import { ROUTES } from "../../routes/routes";

export default function ConversationInfoScreen({ conversationId }) {
  const router = useRouter();
  const [room, setRoom] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [inviting, setInviting] = useState(false);
  const [sendingInvite, setSendingInvite] = useState(false);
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
        {room?.canInvite ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={inviting ? "참여자 초대 닫기" : "참여자 초대"}
            accessibilityState={{ expanded: inviting, disabled: sendingInvite }}
            disabled={sendingInvite}
            onPress={() => setInviting(open => !open)}
            style={styles.backButton}
          >
            <Ionicons name={inviting ? "close" : "add"} size={25} color={SEMANTIC.textPrimary} />
          </Pressable>
        ) : (
          <View style={styles.backButton} />
        )}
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
          <Text style={styles.note}>참가자의 프로필을 확인하거나 신고·차단할 수 있습니다.</Text>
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
                {room?.members?.length
                  ? `참여자 ${room.members.length}명`
                  : "참여자 정보를 확인할 수 없습니다."}
              </Text>
              {room?.members?.map(member => (
                <View key={member.id} style={styles.member}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${member.nickname} 프로필`}
                    disabled={member.available !== true}
                    onPress={() =>
                      router.push({
                        pathname: ROUTES.PUBLIC_PROFILE,
                        params: { userId: member.id },
                      })
                    }
                    style={styles.memberProfile}
                  >
                    <ProfileAvatar avatarId={member.avatarId} size={40} />
                    <Text style={styles.participant}>{member.nickname}</Text>
                  </Pressable>
                  {member.available === true ? <MemberActions userId={member.id} /> : null}
                </View>
              ))}
              {room?.canInvite && inviting && (
                <ChatManagementForm key={room.id} room={room} onPendingChange={setSendingInvite} />
              )}
            </View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  member: { paddingVertical: 16, gap: 12 },
  memberProfile: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 48 },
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
