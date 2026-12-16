import Ionicons from "@expo/vector-icons/Ionicons";
import { useRouter } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import BackIcon from "../../components/BackIcon";
import ProfileAvatar from "../../components/mypage/ProfileAvatar";
import { SEMANTIC } from "../../constants/theme/color";
import useForegroundEffect from "../../hooks/useForegroundEffect";
import { ROUTES } from "../../routes/routes";
import {
  CHAT_REFRESH_INTERVAL_MS,
  getChatRoom,
  listPendingChatInvites,
} from "../../services/api/chat/chatApi";
import ChatManagementForm from "./ChatManagementForm";

export default function ConversationMembersScreen({ conversationId }) {
  const router = useRouter();
  const [room, setRoom] = useState(null);
  const [error, setError] = useState("");
  const [pendingInvites, setPendingInvites] = useState([]);
  const [inviteError, setInviteError] = useState("");
  const [loading, setLoading] = useState(true);
  const [inviting, setInviting] = useState(false);
  const [sendingInvite, setSendingInvite] = useState(false);
  const pending = useRef(null),
    active = useRef(false);
  const load = useCallback(
    async (quiet = false) => {
      if (!active.current || (quiet && pending.current)) return;
      pending.current?.abort();
      const controller = new AbortController();
      const { signal } = controller;
      pending.current = controller;
      if (!quiet) setLoading(true);
      try {
        const [roomResult, inviteResult] = await Promise.allSettled([
          getChatRoom(conversationId, undefined, signal),
          listPendingChatInvites(conversationId, undefined, signal),
        ]);
        if (signal.aborted) return;
        if (roomResult.status === "rejected") throw roomResult.reason;
        setRoom(roomResult.value);
        setError("");
        if (inviteResult.status === "fulfilled") {
          setPendingInvites(inviteResult.value);
          setInviteError("");
        } else {
          setInviteError("대기 중인 초대 목록을 불러오지 못했습니다.");
        }
      } catch (failure) {
        if (!signal.aborted && (!quiet || [401, 403, 404].includes(failure.status))) {
          setRoom(null);
          setPendingInvites([]);
          setError(failure.message || "참여자 정보를 불러오지 못했습니다.");
        }
      } finally {
        if (pending.current === controller) {
          pending.current = null;
          if (!signal.aborted) setLoading(false);
        }
      }
    },
    [conversationId]
  );
  useForegroundEffect(
    useCallback(() => {
      active.current = true;
      void load();
      const timer = setInterval(() => load(true), CHAT_REFRESH_INTERVAL_MS);
      return () => {
        active.current = false;
        clearInterval(timer);
        pending.current?.abort();
        pending.current = null;
      };
    }, [load])
  );
  const rememberInvite = useCallback(
    person => {
      setPendingInvites(current => [...current.filter(item => item.id !== person.id), person]);
      pending.current?.abort();
      pending.current = null;
      void load(true);
    },
    [load]
  );
  const members = room?.members ?? [];
  const activeIds = new Set(members.map(member => member.id));
  const waiting = pendingInvites.filter(person => !activeIds.has(person.id));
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
        <Text style={styles.headerTitle}>참여자</Text>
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
          <Text style={styles.note}>참가자를 누르면 프로필을 확인할 수 있습니다.</Text>
        </View>
        <View style={styles.section}>
          {loading ? (
            <Text>참여자 정보를 불러오는 중...</Text>
          ) : error ? (
            <Pressable accessibilityRole="button" onPress={() => load()}>
              <Text accessibilityRole="alert">{error} 다시 시도</Text>
            </Pressable>
          ) : (
            <View>
              {room?.canInvite && inviting && (
                <ChatManagementForm
                  key={room.id}
                  room={room}
                  pendingInvites={waiting}
                  onInvited={rememberInvite}
                  onPendingChange={setSendingInvite}
                />
              )}
              <Text style={styles.item}>
                {members.length
                  ? `참여자 ${members.length}명`
                  : "참여자 정보를 확인할 수 없습니다."}
              </Text>
              {inviteError ? (
                <Text accessibilityRole="alert" style={styles.note}>
                  {inviteError}
                </Text>
              ) : null}
              {[
                ...members,
                ...waiting.map(person => ({ ...person, available: true, invited: true })),
              ].map(member => (
                <View key={member.id} style={styles.member}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${member.nickname} 프로필${member.invited ? ", 초대 대기 중" : ""}`}
                    disabled={member.available !== true}
                    onPress={() =>
                      router.push({
                        pathname: ROUTES.PUBLIC_PROFILE,
                        params: { userId: member.id },
                      })
                    }
                    style={styles.memberProfile}
                  >
                    <View>
                      <ProfileAvatar avatarId={member.avatarId} size={40} />
                      {member.invited ? (
                        <View testID={`pending-invite-${member.id}`} style={styles.pendingDot} />
                      ) : null}
                    </View>
                    <Text style={styles.participant}>{member.nickname}</Text>
                  </Pressable>
                </View>
              ))}
            </View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  pendingDot: {
    position: "absolute",
    top: 0,
    right: 0,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#F97316",
  },
  member: { paddingVertical: 16 },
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
  item: { color: "#222222", fontSize: 17, paddingVertical: 15 },
});
