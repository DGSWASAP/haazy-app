import { useLocalSearchParams } from "expo-router";
import { useCallback, useMemo, useRef, useState } from "react";
import ChatScreen from "./ChatScreen";
import { readByEveryone, roomForDisplay, sameChatMessage, withReadReceipts } from "./chatDisplay";
import useForegroundEffect from "../../hooks/useForegroundEffect";
import { useCurrentUser } from "../../providers/CurrentUserProvider";
import {
  CHAT_LOOKUP_LIMIT,
  CHAT_REFRESH_INTERVAL_MS,
  compareChatIds,
  createChatMessage,
  getChatApiConfigError,
  getChatRoom,
  lookupChatMessages,
  markChatRead,
  syncChatMessages,
} from "../../services/api/chat/chatApi";
import { watchChatRooms } from "../../services/api/chat/chatRealtime";
import { deleteChatPhoto, sendChatPhoto } from "../../services/api/chat/chatPhotoApi";
import { getSession } from "../../services/session";

export default function ChatRoomScreen() {
  const params = useLocalSearchParams();
  const { identityRevision, profile, status } = useCurrentUser();
  const userId = status === "authenticated" && profile?.id ? String(profile.id) : null;
  const conversationId =
    typeof params.conversationId === "string" && /^[1-9]\d*$/.test(params.conversationId)
      ? params.conversationId
      : null;

  return (
    <ChatRoom
      key={JSON.stringify([identityRevision, userId, conversationId])}
      identityRevision={identityRevision}
      conversationId={conversationId}
      userId={userId}
    />
  );
}

function ChatRoom({ conversationId, identityRevision, userId }) {
  const [room, setRoom] = useState(null);
  const [messages, setMessages] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [liveError, setLiveError] = useState("");
  const foreground = useRef(null);
  const cursor = useRef("0");
  const readCursor = useRef("0");
  const viewedCursor = useRef("0");
  const photoIds = useRef(new Set());
  const configError = getChatApiConfigError();

  const mergeMessages = useCallback(
    incoming => {
      for (const message of incoming) {
        if (message.kind === "PHOTO") photoIds.current.add(message.id);
      }
      setMessages(previous => {
        const byId = new Map(previous.map(message => [message.id, message]));
        for (const message of incoming) {
          const existing = byId.get(message.id);
          if ((existing?.revision ?? -1) > message.revision) continue;
          const next = {
            ...message,
            isRead: false,
            from:
              message.senderId == null ? "unknown" : message.senderId === userId ? "user" : "other",
          };
          if (!sameChatMessage(existing, next)) byId.set(message.id, next);
        }
        if (byId.size === previous.length && previous.every(item => item === byId.get(item.id)))
          return previous;
        const next = [...byId.values()];
        // Map은 기존 순서를 유지하므로 가장 최근의 새 메시지 한 건에는 재정렬이 필요 없다.
        if (incoming.length === 1 && compareChatIds(incoming[0].id, previous.at(-1)?.id ?? "0") > 0)
          return next;
        return next.sort((left, right) => compareChatIds(left.id, right.id));
      });
    },
    [userId]
  );

  const loadMessages = useCallback(
    async function loadMessages({ showLoading = true, queue = false } = {}) {
      const scope = foreground.current;
      if (!scope) return;
      const { signal } = scope.controller;
      if (scope.loading) {
        if (queue) scope.needsSync = true;
        return;
      }
      if (configError || !conversationId || !userId) {
        setErrorMessage(
          configError || (!conversationId ? "채팅방 정보를 확인해주세요." : "로그인이 필요합니다.")
        );
        setIsLoading(false);
        return;
      }
      scope.loading = true;
      if (showLoading) setIsLoading(true);
      let roomVerified = false;
      try {
        const session = await getSession();
        if (signal.aborted) return;
        if (!session || session.identityRevision !== identityRevision)
          throw Object.assign(new Error("로그인 세션이 변경되었습니다."), {
            code: "SESSION_CHANGED",
          });
        const { accessToken } = session;
        const currentRoom = await getChatRoom(conversationId, accessToken, signal);
        if (signal.aborted) return;
        roomVerified = true;
        scope.permission ??= { accessToken };
        setRoom(previous => roomForDisplay(previous, currentRoom));
        if (!scope.socket) {
          scope.socket = watchChatRooms({
            accessToken,
            onReady() {
              if (signal.aborted) return;
              scope.socketReady = true;
              setLiveError("");
              scope.refreshPhotos = true;
              return loadMessages({ showLoading: false, queue: true });
            },
            onUpdate(id, message) {
              if (signal.aborted || !scope.permission || id !== conversationId) return;
              if (message) mergeMessages([message]);
              return loadMessages({ showLoading: false, queue: true });
            },
            onUnavailable() {
              if (signal.aborted) return;
              scope.socketReady = false;
              setLiveError("실시간 연결을 다시 시도하고 있어요.");
            },
          });
          scope.socket.setRooms([conversationId]);
        }
        if (compareChatIds(currentRoom.lastReadMessageId, readCursor.current) > 0)
          readCursor.current = currentRoom.lastReadMessageId;

        let page;
        do {
          page = await syncChatMessages({
            conversationId,
            afterId: cursor.current,
            accessToken,
            signal,
          });
          if (signal.aborted) return;
          if (page.messages.length) mergeMessages(page.messages);
          cursor.current = page.nextCursor;
        } while (page.hasMore);

        const viewed = viewedCursor.current;
        // A live message can appear before REST has filled any gap before it.
        if (
          compareChatIds(viewed, readCursor.current) > 0 &&
          compareChatIds(viewed, cursor.current) <= 0
        ) {
          await markChatRead(conversationId, viewed, signal, accessToken);
          if (signal.aborted) return;
          readCursor.current = viewed;
        }
        if (scope.refreshPhotos) {
          scope.refreshPhotos = false;
          const ids = [...photoIds.current];
          try {
            for (
              let offset = 0;
              offset < ids.length && !signal.aborted;
              offset += CHAT_LOOKUP_LIMIT
            ) {
              const batch = ids.slice(offset, offset + CHAT_LOOKUP_LIMIT);
              const latest = await lookupChatMessages(conversationId, batch, signal, accessToken);
              if (!signal.aborted) mergeMessages(latest);
            }
          } catch (error) {
            scope.refreshPhotos = true;
            throw error;
          }
        }
        if (!signal.aborted) setErrorMessage("");
      } catch (error) {
        if (signal.aborted) return;
        if (
          error.code === "SESSION_CHANGED" ||
          error.status === 403 ||
          (!roomVerified && error.status === 404)
        ) {
          scope.permission = null;
          scope.socket?.close();
          scope.socket = null;
          scope.socketReady = false;
          cursor.current = "0";
          readCursor.current = "0";
          viewedCursor.current = "0";
          photoIds.current.clear();
          setRoom(null);
          setMessages([]);
          setLiveError("");
        }
        setErrorMessage(error.message || "대화를 동기화하지 못했습니다.");
      } finally {
        if (!signal.aborted) {
          scope.loading = false;
          setIsLoading(false);
          if (scope.needsSync) {
            scope.needsSync = false;
            void loadMessages({ showLoading: false });
          }
        }
      }
    },
    [conversationId, configError, identityRevision, mergeMessages, userId]
  );

  const onViewableItemsChanged = useCallback(
    ({ viewableItems }) => {
      if (!foreground.current?.permission) return;
      const nextViewed = viewableItems.reduce(
        (latest, { item }) =>
          item.from !== "user" && compareChatIds(item.id, latest) > 0 ? item.id : latest,
        viewedCursor.current
      );
      if (nextViewed === viewedCursor.current) return;
      viewedCursor.current = nextViewed;
      if (
        compareChatIds(nextViewed, readCursor.current) > 0 &&
        compareChatIds(nextViewed, cursor.current) <= 0
      ) {
        void loadMessages({ showLoading: false, queue: true });
      }
    },
    [loadMessages]
  );

  useForegroundEffect(
    useCallback(() => {
      const controller = new AbortController();
      const scope = {
        controller,
        socket: null,
        socketReady: false,
        loading: false,
        needsSync: false,
        refreshPhotos: photoIds.current.size > 0,
        permission: null,
      };
      foreground.current = scope;
      setLiveError("");
      loadMessages();
      const interval =
        conversationId && userId && !configError
          ? setInterval(() => {
              if (!scope.socketReady) scope.refreshPhotos = true;
              return loadMessages({ showLoading: false });
            }, CHAT_REFRESH_INTERVAL_MS)
          : null;
      return () => {
        clearInterval(interval);
        controller.abort();
        scope.socket?.close();
        foreground.current = null;
      };
    }, [configError, conversationId, loadMessages, userId])
  );

  async function sendMessage({ text, attachment, requestId }) {
    const scope = foreground.current;
    const permission = scope?.permission;
    if (!permission) return false;
    if (attachment && text?.trim()) throw new Error("사진과 글은 별도 메시지로 보내주세요.");
    const { signal } = scope.controller;
    const message = attachment
      ? await sendChatPhoto({
          conversationId,
          image: attachment,
          requestId,
          accessToken: permission.accessToken,
          signal,
        })
      : await createChatMessage({
          conversationId,
          content: text,
          requestId,
          accessToken: permission.accessToken,
          signal,
        });
    if (signal.aborted || scope.permission !== permission) return false;
    mergeMessages([message]);
    return true;
  }

  async function removePhoto(messageId) {
    const scope = foreground.current,
      permission = scope?.permission;
    if (!permission) return false;
    const { signal } = scope.controller;
    const message = await deleteChatPhoto(
      conversationId,
      messageId,
      signal,
      permission.accessToken
    );
    if (signal.aborted || scope.permission !== permission) return false;
    mergeMessages([message]);
    return true;
  }

  const otherMembers =
    room?.members.filter(member => String(member.id) !== userId && member.available !== false) ||
    [];
  const readThrough = readByEveryone(otherMembers);
  const displayedMessages = useMemo(
    () => withReadReceipts(messages, readThrough),
    [messages, readThrough]
  );

  return (
    <ChatScreen
      conversationId={conversationId}
      conversationName={room?.name || "채팅방"}
      partnerId={
        room?.kind !== "GROUP" && otherMembers.length === 1 && otherMembers[0].available === true
          ? otherMembers[0].id
          : null
      }
      initialMessages={displayedMessages}
      onViewableItemsChanged={onViewableItemsChanged}
      isLoading={isLoading}
      errorMessage={errorMessage || liveError}
      onRetry={errorMessage ? () => loadMessages() : undefined}
      onSendMessage={room ? sendMessage : undefined}
      photoOwnerId={userId}
      onDeletePhoto={room ? removePhoto : undefined}
      canSendPhoto={Boolean(room)}
      sendUnavailableReason="채팅방 정보를 불러오면 메시지를 보낼 수 있어요."
    />
  );
}
