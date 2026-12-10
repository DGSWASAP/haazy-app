import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useRef, useState } from "react";
import {
  CHAT_REFRESH_INTERVAL_MS,
  createChatMessage,
  fetchChatMessages,
  fetchChatUserId,
} from "../../services/chatApi";
import { publishConversationUpdate } from "../../services/conversationEvents";
import { getAccessToken } from "../../services/session";
import ChatScreen from "./ChatScreen";

function mergeChatMessages(current, incoming) {
  const byId = new Map(current.map(message => [message.id, message]));
  for (const message of incoming) {
    if (!byId.has(message.id) || byId.get(message.id).revision <= message.revision) {
      byId.set(message.id, message);
    }
  }
  return [...byId.values()].sort((a, b) => a.id.length - b.id.length || a.id.localeCompare(b.id));
}

export default function ChatConversation({ conversationId, partnerName, ...screenProps }) {
  const router = useRouter();
  const active = useRef(null);
  const [messages, setMessages] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSending, setIsSending] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [sendError, setSendError] = useState("");

  useFocusEffect(
    useCallback(() => {
      const controller = new AbortController();
      const { signal } = controller;
      const session = {
        controller,
        accessToken: null,
        userId: null,
        sending: false,
        loading: false,
      };
      active.current = session;
      setMessages([]);
      setIsLoading(true);
      setIsSending(false);
      setLoadError("");
      setSendError("");

      async function load() {
        if (session.loading || signal.aborted) return;
        session.loading = true;
        try {
          const token = await getAccessToken();
          if (!token) {
            session.accessToken = null;
            session.userId = null;
            setMessages([]);
            throw new Error("로그인이 필요합니다. 다시 로그인해주세요.");
          }
          if (token !== session.accessToken) {
            session.userId = await fetchChatUserId(token, signal);
            if (signal.aborted) return;
            session.accessToken = token;
            setMessages([]);
          }
          const data = await fetchChatMessages({
            conversationId,
            accessToken: token,
            userId: session.userId,
            signal,
          });
          const currentToken = await getAccessToken();
          if (signal.aborted || token !== currentToken) return;
          setMessages(current => mergeChatMessages(current, data));
          setLoadError("");
        } catch (error) {
          if (!signal.aborted) {
            if (error.status === 401) setMessages([]);
            setLoadError(error.message || "메시지를 불러오지 못했습니다.");
          }
        } finally {
          session.loading = false;
          if (!signal.aborted) setIsLoading(false);
        }
      }

      session.load = load;
      load();
      const timer = setInterval(load, CHAT_REFRESH_INTERVAL_MS);
      return () => {
        controller.abort();
        clearInterval(timer);
        active.current = null;
      };
    }, [conversationId])
  );

  async function send(message, requestId) {
    const session = active.current;
    if (!session?.userId || session.sending) return false;
    const {
      accessToken,
      userId,
      controller: { signal },
    } = session;
    session.sending = true;
    setIsSending(true);
    setSendError("");
    try {
      if (accessToken !== (await getAccessToken()) || signal.aborted) {
        throw new Error("로그인 세션이 변경되었습니다. 다시 시도해주세요.");
      }
      const saved = await createChatMessage({
        conversationId,
        message,
        requestId,
        accessToken,
        userId,
        signal,
      });
      if (accessToken !== (await getAccessToken()) || signal.aborted) return false;
      setMessages(current => mergeChatMessages(current, [saved]));
      publishConversationUpdate({
        id: conversationId,
        lastMessage: saved.kind === "PHOTO" ? "사진" : saved.text,
        unread: false,
        updatedAt: saved.createdAt,
      });
      return true;
    } catch (error) {
      if (!signal.aborted) setSendError(error.message || "메시지를 보내지 못했습니다.");
      return false;
    } finally {
      session.sending = false;
      if (!signal.aborted) setIsSending(false);
    }
  }

  return (
    <ChatScreen
      {...screenProps}
      conversationId={conversationId}
      partnerName={partnerName}
      initialMessages={messages}
      isLoading={isLoading}
      isSending={isSending}
      errorMessage={sendError || loadError}
      onRetry={sendError ? undefined : () => active.current?.load()}
      onSendMessage={send}
      sendDisabled={Boolean(loadError)}
      onBack={() => (router.canGoBack() ? router.back() : router.replace("/features/chat"))}
    />
  );
}
