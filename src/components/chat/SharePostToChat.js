import { useCallback, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect } from "expo-router";
import { Colors, SEMANTIC } from "../../constants/theme/color";
import useAccountScope from "../../hooks/useAccountScope";
import { useIdentityRevision } from "../../providers/CurrentUserProvider";
import { sharedPostMessage } from "../../routes/sharedPost";
import { createChatMessage, fetchConversationPage } from "../../services/api/chat/chatApi";
import { confirmSharedPostAttempt, getSharedPostAttempt } from "../../services/sharedPostAttempts";
import { Action, Icon } from "../community/CommunityUI";
import LiquidGlass from "../LiquidGlass";
import { PrimaryButton } from "../PrimaryButton";

export default function SharePostToChat(props) {
  const identityRevision = useIdentityRevision();
  return <RoomPicker key={identityRevision} {...props} />;
}

function RoomPicker({ post, palette = SEMANTIC, onClose, onShared }) {
  const identityRevision = useIdentityRevision();
  const capture = useAccountScope();
  const [rooms, setRooms] = useState([]);
  const [request, setRequest] = useState({ page: 0 });
  const [nextPage, setNextPage] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [sentIds, setSentIds] = useState(new Set());
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState("");
  const pending = useRef(false);

  useFocusEffect(
    useCallback(() => {
      if (!request) return;
      let active = true;
      async function load() {
        let scope;
        try {
          scope = await capture();
          if (!active) return;
          const result = await fetchConversationPage({
            accessToken: scope.token,
            page: request.page,
            signal: scope.signal,
          });
          if (!active || scope.signal.aborted) return;
          setRooms(previous => [
            ...new Map([...previous, ...result.content].map(room => [room.id, room])).values(),
          ]);
          setNextPage(result.hasNext ? result.page + 1 : null);
        } catch (error) {
          if (active && !scope?.signal.aborted)
            setLoadError({
              page: request.page,
              message: error.message || "채팅방을 불러오지 못했습니다.",
            });
        } finally {
          if (active && !scope?.signal.aborted) setRequest(null);
        }
      }
      void load();
      return () => {
        active = false;
      };
    }, [capture, request])
  );

  async function send() {
    if (!selectedIds.size || pending.current) return;
    pending.current = true;
    setSending(true);
    setSendError("");
    let scope;
    try {
      scope = await capture();
      const content = sharedPostMessage(post);
      let failed = 0;
      for (const conversationId of selectedIds) {
        if (scope.signal.aborted) return;
        try {
          const attempt = getSharedPostAttempt(identityRevision, conversationId, content);
          await createChatMessage({
            conversationId,
            content: attempt.content,
            requestId: attempt.requestId,
            accessToken: scope.token,
            signal: scope.signal,
          });
          if (scope.signal.aborted) return;
          confirmSharedPostAttempt(attempt);
          setSentIds(previous => new Set(previous).add(conversationId));
          setSelectedIds(previous => {
            const next = new Set(previous);
            next.delete(conversationId);
            return next;
          });
        } catch {
          failed += 1;
        }
      }
      if (scope.signal.aborted) return;
      if (failed) setSendError(`${failed}개 채팅방에 보내지 못했습니다. 다시 시도해주세요.`);
      else onShared();
    } catch (error) {
      if (!scope?.signal.aborted) setSendError(error.message || "게시글을 보내지 못했습니다.");
    } finally {
      pending.current = false;
      setSending(false);
    }
  }

  function requestPage(page) {
    setLoadError(null);
    setRequest({ page });
  }

  function close() {
    if (!pending.current) onClose();
  }

  const primary = { color: palette.textPrimary };
  const secondary = { color: palette.textSecondary };
  const dark = palette === Colors.dark;

  return (
    <Modal transparent animationType="fade" onRequestClose={close}>
      <SafeAreaView style={styles.backdrop}>
        <LiquidGlass
          accessibilityViewIsModal
          colorScheme={dark ? "dark" : "light"}
          style={styles.dialog}
        >
          <View style={styles.heading}>
            <Text accessibilityRole="header" style={[styles.title, primary]}>
              공유할 채팅방
            </Text>
            <Action label="닫기" disabled={sending} onPress={close}>
              <Icon name="close" size={24} color={palette.textPrimary} />
            </Action>
          </View>
          <FlatList
            data={rooms}
            style={styles.list}
            keyExtractor={room => room.id}
            renderItem={({ item }) => {
              const selected = selectedIds.has(item.id);
              const sent = sentIds.has(item.id);
              const disabled = sending || sent;
              return (
                <Pressable
                  accessibilityRole="checkbox"
                  accessibilityLabel={item.name}
                  accessibilityHint={sent ? "공유 완료" : item.lastMessage || undefined}
                  accessibilityState={{ checked: selected, disabled }}
                  disabled={disabled}
                  onPress={() => {
                    setSelectedIds(previous => {
                      const next = new Set(previous);
                      if (next.has(item.id)) next.delete(item.id);
                      else next.add(item.id);
                      return next;
                    });
                  }}
                  style={({ pressed }) => [
                    styles.room,
                    (selected || pressed) && (dark ? styles.darkHighlight : styles.highlight),
                  ]}
                >
                  <View style={styles.roomCopy}>
                    <Text numberOfLines={1} style={[styles.roomName, primary]}>
                      {item.name}
                    </Text>
                    {item.lastMessage ? (
                      <Text numberOfLines={1} style={secondary}>
                        {item.lastMessage}
                      </Text>
                    ) : null}
                  </View>
                  {sent ? (
                    <Text style={secondary}>공유 완료</Text>
                  ) : (
                    <Icon
                      name={selected ? "checkbox" : "square-outline"}
                      color={palette.textSecondary}
                    />
                  )}
                </Pressable>
              );
            }}
            ListEmptyComponent={
              !request && !loadError ? (
                <Text style={secondary}>참여 중인 채팅방이 없습니다.</Text>
              ) : null
            }
            ListFooterComponent={
              request ? (
                <ActivityIndicator
                  accessibilityLabel="채팅방 불러오는 중"
                  color={palette.textSecondary}
                />
              ) : loadError ? (
                <>
                  <Text accessibilityRole="alert" style={secondary}>
                    {loadError.message}
                  </Text>
                  <Action label="다시 불러오기" onPress={() => requestPage(loadError.page)}>
                    <Text style={primary}>다시 불러오기</Text>
                  </Action>
                </>
              ) : nextPage !== null ? (
                <Action label="채팅방 더 보기" onPress={() => requestPage(nextPage)}>
                  <Text style={primary}>채팅방 더 보기</Text>
                </Action>
              ) : null
            }
          />
          {sendError ? (
            <Text accessibilityRole="alert" style={primary}>
              {sendError}
            </Text>
          ) : null}
          <PrimaryButton
            title={selectedIds.size ? `${selectedIds.size}개 채팅방에 보내기` : "게시글 보내기"}
            onPress={send}
            loading={sending}
            disabled={!selectedIds.size}
          />
        </LiquidGlass>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
    backgroundColor: "transparent",
  },
  dialog: {
    width: "100%",
    maxWidth: 440,
    maxHeight: "90%",
    gap: 12,
    padding: 20,
  },
  heading: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  title: { fontSize: 20, fontWeight: "700", flexShrink: 1 },
  list: { flexGrow: 0, flexShrink: 1 },
  room: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 48,
    gap: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
  },
  roomCopy: { flex: 1, minWidth: 0 },
  roomName: { fontSize: 16 },
  highlight: { backgroundColor: "rgba(0, 0, 0, 0.07)" },
  darkHighlight: { backgroundColor: "rgba(255, 255, 255, 0.14)" },
});
