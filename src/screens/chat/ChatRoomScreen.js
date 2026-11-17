import { useLocalSearchParams } from "expo-router";
import { useCallback, useRef, useState } from "react";
import ChatScreen from "./ChatScreen";
import useForegroundEffect from "../../hooks/useForegroundEffect";
import { useCurrentUser } from "../../providers/CurrentUserProvider";
import {
  compareChatIds,
  createChatMessage,
  getChatApiConfigError,
  getChatRoom,
  markChatRead,
  syncChatMessages,
} from "../../services/api/chat/chatApi";

export default function ChatRoomScreen() {
  const params = useLocalSearchParams();
  const { profile, status } = useCurrentUser();
  const userId = status === "authenticated" && profile?.id ? String(profile.id) : null;
  const conversationId =
    typeof params.conversationId === "string" && /^[1-9]\d*$/.test(params.conversationId)
      ? params.conversationId
      : null;

  return (
    <ChatRoom
      key={JSON.stringify([userId, conversationId])}
      conversationId={conversationId}
      userId={userId}
    />
  );
}

function ChatRoom({ conversationId, userId }) {
  const [room, setRoom] = useState(null);
  const [messages, setMessages] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const foreground = useRef(null);
  const loading = useRef(false);
  const cursor = useRef("0");
  const readCursor = useRef("0");
  const configError = getChatApiConfigError();

  const mergeMessages = useCallback(
    incoming => {
      setMessages(previous => {
        const byId = new Map(previous.map(message => [message.id, message]));
        for (const message of incoming) {
          if ((byId.get(message.id)?.revision ?? -1) > message.revision) continue;
          byId.set(message.id, {
            ...message,
            from:
              message.senderId == null ? "unknown" : message.senderId === userId ? "user" : "other",
          });
        }
        return [...byId.values()].sort((left, right) => compareChatIds(left.id, right.id));
      });
    },
    [userId]
  );

  const loadMessages = useCallback(
    async ({ showLoading = true } = {}) => {
      const signal = foreground.current?.signal;
      if (!signal || loading.current) return;
      if (configError || !conversationId || !userId) {
        setErrorMessage(
          configError || (!conversationId ? "채팅방 정보를 확인해주세요." : "로그인이 필요합니다.")
        );
        setIsLoading(false);
        return;
      }
      loading.current = true;
      if (showLoading) setIsLoading(true);
      try {
        const currentRoom = await getChatRoom(conversationId, undefined, signal);
        if (signal.aborted) return;
        setRoom(currentRoom);
        if (compareChatIds(currentRoom.lastReadMessageId, readCursor.current) > 0)
          readCursor.current = currentRoom.lastReadMessageId;

        let page;
        do {
          page = await syncChatMessages({
            conversationId,
            afterId: cursor.current,
            signal,
          });
          if (signal.aborted) return;
          if (page.messages.length) mergeMessages(page.messages);
          cursor.current = page.nextCursor;
        } while (page.hasMore);

        if (compareChatIds(cursor.current, readCursor.current) > 0) {
          await markChatRead(conversationId, cursor.current, signal);
          if (signal.aborted) return;
          readCursor.current = cursor.current;
        }
        setErrorMessage("");
      } catch (error) {
        if (!signal.aborted) setErrorMessage(error.message || "대화를 동기화하지 못했습니다.");
      } finally {
        if (!signal.aborted) {
          loading.current = false;
          setIsLoading(false);
        }
      }
    },
    [conversationId, configError, mergeMessages, userId]
  );

  useForegroundEffect(
    useCallback(() => {
      const controller = new AbortController();
      foreground.current = controller;
      loadMessages();
      const timer =
        conversationId && userId && !configError
          ? setInterval(() => loadMessages({ showLoading: false }), 10000)
          : null;
      return () => {
        controller.abort();
        foreground.current = null;
        loading.current = false;
        clearInterval(timer);
      };
    }, [loadMessages, conversationId, configError, userId])
  );

  async function sendMessage({ text, requestId }) {
    const signal = foreground.current?.signal;
    if (!signal) return false;
    const message = await createChatMessage({
      conversationId,
      content: text,
      requestId,
      signal,
    });
    if (signal.aborted) return false;
    mergeMessages([message]);
    return true;
  }

  const otherMembers = room?.members.filter(member => String(member.id) !== userId) || [];
  const displayedMessages = messages.map(message => ({
    ...message,
    isRead:
      message.from === "user" &&
      otherMembers.length > 0 &&
      otherMembers.every(
        member => compareChatIds(String(member.lastReadMessageId ?? 0), message.id) >= 0
      ),
  }));

  return (
    <ChatScreen
      conversationId={conversationId}
      conversationName={room?.name || "채팅방"}
      initialMessages={displayedMessages}
      isLoading={isLoading}
      errorMessage={errorMessage}
      onRetry={() => loadMessages()}
      onSendMessage={room ? sendMessage : undefined}
      canSendPhoto={false}
      sendUnavailableReason="채팅방 정보를 불러오면 메시지를 보낼 수 있어요."
    />
  );
}
