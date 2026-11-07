import { useLocalSearchParams } from "expo-router";
import { useCallback, useRef, useState } from "react";
import ChatScreen from "./ChatScreen";
import useForegroundEffect from "../../hooks/useForegroundEffect";
import {
  CHAT_SEND_UNAVAILABLE_REASON,
  fetchChatMessages,
  getChatRoom,
  getChatApiConfigError,
} from "../../services/api/chat/chatApi";

export default function ChatRoomScreen() {
  const params = useLocalSearchParams();
  const conversationId =
    typeof params.conversationId === "string" && /^[1-9]\d*$/.test(params.conversationId)
      ? params.conversationId
      : null;
  const [room, setRoom] = useState(null);
  const [messages, setMessages] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const active = useRef(false),
    pending = useRef(null);
  const configError = getChatApiConfigError();

  const loadMessages = useCallback(
    async ({ showLoading = true } = {}) => {
      if (!active.current || pending.current) return;
      if (configError || !conversationId) {
        setErrorMessage(configError || "채팅방 정보를 확인해주세요.");
        setIsLoading(false);
        return;
      }
      const controller = new AbortController();
      pending.current = controller;
      if (showLoading) setIsLoading(true);
      try {
        const [currentRoom, currentMessages] = await Promise.all([
          getChatRoom(conversationId, undefined, controller.signal),
          fetchChatMessages({ conversationId, signal: controller.signal }),
        ]);
        if (controller.signal.aborted) return;
        setRoom(currentRoom);
        setMessages(currentMessages);
        setErrorMessage("");
      } catch (error) {
        if (!controller.signal.aborted)
          setErrorMessage(error.message || "메시지를 불러오지 못했습니다.");
      } finally {
        if (pending.current === controller && !controller.signal.aborted) {
          controller.abort();
          pending.current = null;
          setIsLoading(false);
        }
      }
    },
    [conversationId, configError]
  );

  useForegroundEffect(
    useCallback(() => {
      active.current = true;
      setRoom(null);
      setMessages([]);
      loadMessages();
      const timer =
        conversationId && !configError
          ? setInterval(() => loadMessages({ showLoading: false }), 10000)
          : null;
      return () => {
        active.current = false;
        pending.current?.abort();
        pending.current = null;
        clearInterval(timer);
      };
    }, [loadMessages, conversationId, configError])
  );

  return (
    <ChatScreen
      conversationId={conversationId}
      conversationName={room?.name || "채팅방"}
      initialMessages={messages}
      isLoading={isLoading}
      errorMessage={errorMessage}
      onRetry={() => loadMessages()}
      sendUnavailableReason={CHAT_SEND_UNAVAILABLE_REASON}
    />
  );
}
