import Ionicons from "@expo/vector-icons/Ionicons";
import { useRouter } from "expo-router";
import { memo, useCallback, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import SubPageHeader from "../../components/mypage/SubPageHeader";
import ProfileAvatar from "../../components/mypage/ProfileAvatar";
import { SEMANTIC } from "../../constants/theme/color";
import useForegroundEffect from "../../hooks/useForegroundEffect";
import { ROUTES } from "../../routes/routes";
import { decideChatInvitation, getChatInvitation } from "../../services/api/chat/chatApi";
import {
  listNotifications,
  markNotificationRead,
  notificationTarget,
} from "../../services/api/settings/notificationInboxApi";

const REFRESH_INTERVAL_MS = 10000;
const entryKey = entry => `${entry.source}:${entry.id}`;

function titleOf(entry) {
  if (entry.type === "CHAT_INVITATION") return entry.title || "채팅방 초대";
  if (entry.type === "NOTICE") return entry.title || "공지사항";
  if (entry.type === "CHAT_MESSAGE") return "새 채팅 메시지";
  if (entry.type.startsWith("ERRAND_")) return "심부름 상태 변경";
  return "새 알림";
}

// 응답 필드를 전부 비교한다. 제목이 같아도 대상이나 초대 상태가 달라지면 새 항목을 쓴다.
function sameEntry(previous, next) {
  if (!previous) return false;
  const keys = Object.keys(next);
  return (
    keys.length === Object.keys(previous).length &&
    keys.every(key => Object.hasOwn(previous, key) && previous[key] === next[key])
  );
}

function replaceFirstPage(previous, content, keepTail) {
  const page = content.map((entry, index) =>
    sameEntry(previous[index], entry) ? previous[index] : entry
  );
  if ((keepTail || previous.length === page.length) && page.every((row, i) => row === previous[i]))
    return previous;
  return keepTail ? [...page, ...previous.slice(page.length)] : page;
}

const NotificationRow = memo(function NotificationRow({ entry, disabled, activate }) {
  const date = useMemo(() => new Date(entry.createdAt).toLocaleString("ko-KR"), [entry.createdAt]);
  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${titleOf(entry)}${entry.readAt ? "" : ", 읽지 않음"}`}
        disabled={disabled}
        onPress={() => activate(entry)}
        style={styles.details}
      >
        <Text style={styles.meta}>
          {entry.type === "NOTICE"
            ? "공지사항"
            : entry.type === "CHAT_INVITATION"
              ? "채팅방 초대"
              : "푸시 알림"}
        </Text>
        <Text style={styles.title}>{titleOf(entry)}</Text>
        <Text style={styles.meta}>{date}</Text>
        {["ACCEPTED", "DECLINED"].includes(entry.invitationStatus) ? (
          <Text style={styles.meta}>
            {entry.invitationStatus === "ACCEPTED" ? "수락함" : "거절함"}
          </Text>
        ) : null}
      </Pressable>
      {entry.invitationStatus === "PENDING" ? (
        <>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="초대 수락"
            disabled={disabled}
            onPress={() => activate(entry, "ACCEPTED")}
            style={styles.action}
          >
            <Ionicons name="checkbox-outline" size={24} color="#087443" accessible={false} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="초대 거절"
            disabled={disabled}
            onPress={() => activate(entry, "DECLINED")}
            style={styles.action}
          >
            <Ionicons name="close-circle-outline" size={24} color="#B42318" accessible={false} />
          </Pressable>
        </>
      ) : null}
      <View accessible={false} style={[styles.dot, !entry.readAt && styles.unread]} />
    </View>
  );
});

export default function NotificationInboxScreen() {
  const router = useRouter();
  const [entries, setEntries] = useState([]);
  const [localOffset, setLocalOffset] = useState(null);
  const [loaded, setLoaded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [{ page, hasNext }, setPagination] = useState({ page: 0, hasNext: false });
  const [loadError, setLoadError] = useState("");
  const [error, setError] = useState("");
  const [preview, setPreview] = useState(null);
  const [working, setWorking] = useState(null);
  const scope = useRef(null);
  const action = useRef(null);
  const reading = useRef(null);
  const firstPageKeys = useRef([]);

  const load = useCallback(async (next = 0, quiet = false) => {
    const signal = scope.current?.signal;
    if (
      !signal ||
      signal.aborted ||
      action.current ||
      (reading.current && (quiet || !reading.current.quiet))
    )
      return;
    const request = { quiet };
    reading.current = request;
    if (!quiet) {
      setLoading(true);
      setLoadError("");
      setError("");
    }
    try {
      const result = await listNotifications({ page: next }, undefined, signal);
      if (signal.aborted || reading.current !== request) return;
      // 기기의 시간대가 바뀌면 같은 알림의 현지 시각도 새로 표시한다.
      setLocalOffset(new Date().getTimezoneOffset());
      let preserveLaterPages = false;
      if (next === 0) {
        const keys = result.content.map(entryKey);
        const previous = firstPageKeys.current;
        // A shifted first page invalidates every offset already loaded.
        preserveLaterPages =
          quiet &&
          result.hasNext &&
          keys.length === previous.length &&
          keys.every((key, index) => key === previous[index]);
        firstPageKeys.current = keys;
      }
      setEntries(previous => {
        if (next === 0) return replaceFirstPage(previous, result.content, preserveLaterPages);
        return [
          ...new Map(
            [...previous, ...result.content].map(entry => [entryKey(entry), entry])
          ).values(),
        ];
      });
      setLoaded(true);
      setLoadError("");
      if (!preserveLaterPages)
        setPagination(previous =>
          previous.page === result.page && previous.hasNext === result.hasNext
            ? previous
            : { page: result.page, hasNext: result.hasNext }
        );
    } catch (failure) {
      if (signal.aborted || reading.current !== request) return;
      if ([401, 403].includes(failure.status) || failure.code === "SESSION_CHANGED") {
        firstPageKeys.current = [];
        setEntries([]);
        setPagination({ page: 0, hasNext: false });
        setLoaded(false);
        setError("");
        setPreview(null);
      } else if (quiet) return;
      setLoadError(failure.message || "알림을 불러오지 못했습니다.");
    } finally {
      if (reading.current === request) {
        reading.current = null;
        if (!quiet) setLoading(false);
      }
    }
  }, []);

  useForegroundEffect(
    useCallback(() => {
      const controller = new AbortController();
      scope.current = controller;
      void load();
      const timer = setInterval(() => void load(0, true), REFRESH_INTERVAL_MS);
      return () => {
        clearInterval(timer);
        controller.abort();
        scope.current = null;
        reading.current = null;
        action.current?.controller.abort();
        action.current = null;
        setWorking(null);
        setPreview(null);
      };
    }, [load])
  );

  const closePreview = useCallback(() => {
    if (action.current?.isPreview) {
      action.current.controller.abort();
      action.current = null;
      setWorking(null);
    }
    setPreview(null);
  }, []);

  const openConversation = useCallback(
    conversationId => {
      closePreview();
      router.push({ pathname: ROUTES.CHAT_ROOM, params: { conversationId } });
    },
    [router, closePreview]
  );

  const activate = useCallback(
    async (entry, decision) => {
      const scopeSignal = scope.current?.signal;
      if (
        !scopeSignal ||
        scopeSignal.aborted ||
        action.current ||
        (reading.current && !reading.current.quiet)
      )
        return;
      reading.current = null;
      const isInvite = entry.type === "CHAT_INVITATION";
      const request = { controller: new AbortController(), isPreview: isInvite && !decision };
      const { signal } = request.controller;
      const key = entryKey(entry);
      action.current = request;
      setWorking(key);
      setError("");
      if (request.isPreview) setPreview({ roomName: titleOf(entry), loading: true });
      let conflictMessage = "";
      try {
        if (decision) {
          const receipt = await decideChatInvitation(entry.id, decision, undefined, signal);
          if (signal.aborted) return;
          if (receipt.roomId !== entry.targetId)
            throw new Error("초대받은 채팅방을 확인하지 못했습니다.");
          setEntries(current =>
            current.map(item =>
              entryKey(item) === key
                ? {
                    ...item,
                    invitationStatus: receipt.status,
                    readAt: item.readAt || new Date().toISOString(),
                  }
                : item
            )
          );
          if (decision === "ACCEPTED") openConversation(receipt.roomId);
          return;
        }
        if (!entry.readAt) {
          try {
            await markNotificationRead(entry, undefined, signal);
            if (signal.aborted) return;
            setEntries(current =>
              current.map(item =>
                entryKey(item) === key ? { ...item, readAt: new Date().toISOString() } : item
              )
            );
          } catch (failure) {
            if (
              signal.aborted ||
              [401, 403].includes(failure.status) ||
              failure.code === "SESSION_CHANGED"
            )
              throw failure;
            setError("읽음 상태를 저장하지 못했습니다.");
          }
        }
        if (isInvite) {
          const detail = await getChatInvitation(entry.id, undefined, signal);
          if (!signal.aborted) {
            setPreview({
              ...detail,
              conversationId: entry.invitationStatus === "ACCEPTED" ? entry.targetId : null,
            });
          }
        } else {
          const target = notificationTarget(entry);
          if (target) router.push(target);
        }
      } catch (failure) {
        if (signal.aborted) return;
        const message = failure.message || "알림을 처리하지 못했습니다.";
        if (request.isPreview) setPreview({ roomName: titleOf(entry), error: message });
        else if (decision && failure.status === 409) conflictMessage = message;
        else setError(message);
      } finally {
        if (action.current === request) {
          action.current = null;
          setWorking(null);
          if (conflictMessage) {
            await load();
            if (!scopeSignal.aborted) setError(conflictMessage);
          }
        }
      }
    },
    [load, router, openConversation]
  );

  const visibleError = error || loadError;
  return (
    <View style={styles.screen}>
      <SubPageHeader
        title="알림"
        rightAction={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="알림 설정"
            onPress={() => router.push(ROUTES.NOTIFICATIONS)}
            style={styles.settings}
          >
            <Ionicons
              name="settings-outline"
              size={23}
              color={SEMANTIC.textPrimary}
              accessible={false}
            />
          </Pressable>
        }
      />
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={loading && loaded} onRefresh={() => load()} />}
      >
        {loading && !loaded ? <ActivityIndicator accessibilityLabel="알림 불러오는 중" /> : null}
        {visibleError ? (
          <Text accessibilityRole="alert" style={styles.error}>
            {visibleError}
          </Text>
        ) : null}
        {!loaded && loadError && !loading ? (
          <Pressable accessibilityRole="button" style={styles.more} onPress={() => load()}>
            <Text style={styles.title}>다시 불러오기</Text>
          </Pressable>
        ) : null}
        {loaded && !entries.length ? (
          <Text style={styles.meta}>도착한 알림이 없습니다.</Text>
        ) : null}
        {entries.map(entry => (
          <NotificationRow
            key={`${entryKey(entry)}:${localOffset}`}
            entry={entry}
            disabled={loading || working !== null}
            activate={activate}
          />
        ))}
        {hasNext ? (
          <Pressable
            accessibilityRole="button"
            disabled={loading || working !== null}
            onPress={() => load(page + 1)}
            style={styles.more}
          >
            <Text style={styles.title}>{loading ? "불러오는 중" : "알림 더 보기"}</Text>
          </Pressable>
        ) : null}
      </ScrollView>
      {preview ? (
        <Modal transparent animationType="fade" onRequestClose={closePreview}>
          <View style={styles.overlay}>
            <View accessibilityViewIsModal style={styles.dialog}>
              <Text accessibilityRole="header" style={styles.title}>
                {preview.roomName}
              </Text>
              <Text style={styles.meta}>현재 참여자</Text>
              {preview.loading ? (
                <ActivityIndicator accessibilityLabel="참여자 불러오는 중" />
              ) : null}
              {preview.error ? (
                <Text accessibilityRole="alert" style={styles.error}>
                  {preview.error}
                </Text>
              ) : null}
              {preview.members?.length === 0 ? (
                <Text style={styles.meta}>표시할 참여자가 없습니다.</Text>
              ) : null}
              <ScrollView>
                {preview.members?.map(member => (
                  <View key={member.id} style={styles.member}>
                    <ProfileAvatar avatarId={member.avatarId} size={36} />
                    <Text style={styles.memberName}>{member.nickname}</Text>
                  </View>
                ))}
              </ScrollView>
              {preview.conversationId ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="채팅방 열기"
                  style={styles.more}
                  onPress={() => openConversation(preview.conversationId)}
                >
                  <Text style={styles.title}>채팅방 열기</Text>
                </Pressable>
              ) : null}
              <Pressable accessibilityRole="button" style={styles.more} onPress={closePreview}>
                <Text style={styles.title}>닫기</Text>
              </Pressable>
            </View>
          </View>
        </Modal>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: SEMANTIC.background },
  settings: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  content: { padding: 20, width: "100%", maxWidth: 580, alignSelf: "center", gap: 10 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingRight: 12,
    backgroundColor: SEMANTIC.surfaceElevated,
    borderRadius: 16,
  },
  details: { flex: 1, minWidth: 0, paddingVertical: 13, paddingLeft: 14, paddingRight: 6, gap: 4 },
  title: { fontSize: 16, fontWeight: "600", color: SEMANTIC.textPrimary },
  meta: { fontSize: 13, color: SEMANTIC.textSecondary },
  action: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  dot: { width: 8, height: 8, borderRadius: 4 },
  unread: { backgroundColor: "#2563EB" },
  more: { minHeight: 44, alignItems: "center", justifyContent: "center" },
  error: { color: "#B42318" },
  overlay: { flex: 1, justifyContent: "center", padding: 24, backgroundColor: "rgba(0,0,0,0.25)" },
  dialog: {
    width: "100%",
    maxWidth: 360,
    maxHeight: "85%",
    alignSelf: "center",
    gap: 10,
    padding: 20,
    borderRadius: 20,
    backgroundColor: SEMANTIC.surfaceElevated,
  },
  member: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: 12 },
  memberName: { flexShrink: 1, color: SEMANTIC.textPrimary },
});
