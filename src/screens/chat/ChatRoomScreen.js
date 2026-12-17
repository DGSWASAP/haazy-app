import { chatTicket, saveRoom, forgetRoom } from "../../services/offlineChat";
import { useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import ChatScreen from "./ChatScreen";
import { readByEveryone, roomForDisplay, sameChatMessage, withReadReceipts } from "./chatDisplay";
import useForegroundEffect from "../../hooks/useForegroundEffect";
import { ReadScope } from "../../hooks/useScopedRead";
import { useCurrentUser } from "../../providers/CurrentUserProvider";
import {
  CHAT_HISTORY_PAGE_SIZE,
  CHAT_LOOKUP_LIMIT,
  CHAT_REFRESH_INTERVAL_MS,
  compareChatIds,
  createChatMessage,
  fetchChatHistoryPage,
  getChatApiConfigError,
  getChatRoom,
  lookupChatMessages,
  markChatRead,
  syncChatMessages,
} from "../../services/api/chat/chatApi";
import { watchChatRooms } from "../../services/api/chat/chatRealtime";
import { deleteChatPhoto, sendChatPhoto } from "../../services/api/chat/chatPhotoApi";
import { getSession } from "../../services/session";
import { photoDeleteDeadline } from "../../services/chatPhotoDeletion";

export default function ChatRoomScreen() {
  const params = useLocalSearchParams();
  const { identityRevision, profile, status } = useCurrentUser();
  const userId = status === "authenticated" && profile?.id ? String(profile.id) : null;
  const conversationId =
    typeof params.conversationId === "string" && /^[1-9]\d*$/.test(params.conversationId)
      ? params.conversationId
      : null;

  return (
    <ReadScope key={JSON.stringify([identityRevision, userId, conversationId])}>
      <ChatRoom
        identityRevision={identityRevision}
        conversationId={conversationId}
        userId={userId}
      />
    </ReadScope>
  );
}

function ChatRoom({ conversationId, identityRevision, userId }) {
  const [ticket] = useState(chatTicket);
  const [synced, setSynced] = useState(false);
  const [room, setRoom] = useState(null);
  const [messages, setMessages] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [liveError, setLiveError] = useState("");
  const [historyStatus, setHistoryStatus] = useState(null);
  const history = useRef(null);
  const foreground = useRef(null);
  const cursor = useRef("0");
  const readCursor = useRef("0");
  const viewedCursor = useRef("0");
  const photoIds = useRef(new Set());
  const configError = getChatApiConfigError();

  useEffect(() => {
    if (synced && room && ticket?.identity === identityRevision && String(ticket?.owner) === userId)
      void saveRoom(ticket, room, messages);
  }, [synced, room, messages, ticket, identityRevision, userId]);

  const mergeMessages = useCallback(
    (incoming, oldestId) => {
      if (oldestId) {
        for (const id of photoIds.current) {
          if (compareChatIds(id, oldestId) < 0) photoIds.current.delete(id);
        }
      }
      for (const message of incoming) {
        if (message.kind === "PHOTO") photoIds.current.add(message.id);
      }
      setMessages(previous => {
        // A live revision may have arrived before we knew where the recent window starts.
        const visible = oldestId
          ? previous.filter(message => compareChatIds(message.id, oldestId) >= 0)
          : previous;
        const byId = new Map(visible.map(message => [message.id, message]));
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

  const setOlderBoundary = useCallback((beforeId, firstId) => {
    history.current = beforeId ? { beforeId, firstId } : null;
    setHistoryStatus(beforeId ? "ready" : null);
  }, []);

  const confirmVisible = useCallback(
    async (scope, accessToken) => {
      scope.needsRead = false;
      const viewed = viewedCursor.current;
      // A live message can appear before REST has filled any gap before it.
      if (
        compareChatIds(viewed, readCursor.current) <= 0 ||
        compareChatIds(viewed, cursor.current) > 0
      )
        return;
      const { signal } = scope.controller;
      await markChatRead(conversationId, viewed, signal, accessToken);
      if (!signal.aborted) readCursor.current = viewed;
    },
    [conversationId]
  );

  const loadMessages = useCallback(
    async function loadMessages({
      showLoading = true,
      queue = false,
      older = false,
      readOnly = false,
    } = {}) {
      const scope = foreground.current;
      if (!scope || (readOnly && !scope.permission)) return;
      const { signal } = scope.controller;
      if (older) {
        if (!scope.permission || !history.current || scope.loadOlder) return;
        scope.loadOlder = true;
        setHistoryStatus("loading");
      }
      if (scope.loading) {
        if (queue) scope.needsSync = true;
        if (readOnly) scope.needsRead = true;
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
      const loadingOlder = scope.loadOlder;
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
        if (readOnly) {
          // Visibility alone does not invalidate room details or the message history.
          await confirmVisible(scope, accessToken);
          return;
        }
        if (loadingOlder) {
          // Serialize with room checks and /sync. Older rows never advance either read cursor.
          const updates = new Map();
          scope.historyUpdates = updates;
          const { beforeId, firstId } = history.current;
          const previous = await fetchChatHistoryPage({
            conversationId,
            beforeId,
            accessToken,
            signal,
          });
          if (signal.aborted) return;
          if (previous.length) {
            mergeMessages(
              previous.map(message => {
                const live = updates.get(message.id);
                return live && live.revision > message.revision ? live : message;
              })
            );
          }
          const hasEarlier =
            previous.length === CHAT_HISTORY_PAGE_SIZE && previous[0].id !== firstId;
          setOlderBoundary(hasEarlier ? previous[0].id : null, firstId);
          return;
        }
        const currentRoom = await getChatRoom(conversationId, accessToken, signal);
        if (signal.aborted) return;
        roomVerified = true;
        scope.permission ??= { accessToken };
        setRoom(previous => roomForDisplay(previous, currentRoom));
        if (!scope.socket) {
          scope.socket = watchChatRooms({
            accessToken,
            batchReadReceipts: true,
            onReady() {
              if (signal.aborted) return;
              scope.socketReady = true;
              setLiveError("");
              scope.refreshPhotos = true;
              return loadMessages({ showLoading: false, queue: true });
            },
            onUpdate(id, message) {
              if (signal.aborted || !scope.permission || id !== conversationId) return;
              if (message) {
                if (!history.current || compareChatIds(message.id, history.current.beforeId) >= 0) {
                  mergeMessages([message]);
                } else {
                  // Keep concurrent deletions only for the duration of this history request.
                  const updates = scope.historyUpdates;
                  if (updates && (updates.get(message.id)?.revision ?? -1) < message.revision)
                    updates.set(message.id, message);
                }
              }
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
          if (
            cursor.current === "0" &&
            page.hasMore &&
            page.messages.length === CHAT_HISTORY_PAGE_SIZE
          ) {
            // Only long rooms need a tail snapshot. /sync resumes from its last confirmed ID.
            roomVerified = false;
            const recent = await fetchChatHistoryPage({ conversationId, accessToken, signal });
            if (signal.aborted) return;
            roomVerified = true;
            const last = recent.at(-1)?.id;
            if (
              recent.length !== CHAT_HISTORY_PAGE_SIZE ||
              compareChatIds(last, page.nextCursor) <= 0
            )
              throw new Error("최근 메시지의 범위를 확인하지 못했습니다.");
            const overlap = recent.some(message => message.id === page.nextCursor);
            const before = overlap ? null : recent[0].id;
            mergeMessages(overlap ? [...page.messages, ...recent] : recent, before);
            setOlderBoundary(before, page.messages[0].id);
            cursor.current = last;
            break;
          }
          if (page.messages.length) mergeMessages(page.messages);
          cursor.current = page.nextCursor;
        } while (page.hasMore);

        setSynced(true);
        await confirmVisible(scope, accessToken);
        if (signal.aborted) return;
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
          error.status === 401 ||
          error.status === 403 ||
          (!roomVerified && error.status === 404)
        ) {
          setSynced(false);
          void forgetRoom(ticket, conversationId);
          scope.permission = null;
          scope.socket?.close();
          scope.socket = null;
          scope.socketReady = false;
          scope.needsSync = false;
          scope.needsRead = false;
          scope.loadOlder = false;
          setOlderBoundary(null);
          cursor.current = "0";
          readCursor.current = "0";
          viewedCursor.current = "0";
          photoIds.current.clear();
          setRoom(null);
          setMessages([]);
          setLiveError("");
        } else if (loadingOlder) {
          setHistoryStatus("error");
          return;
        }
        setErrorMessage(error.message || "대화를 동기화하지 못했습니다.");
      } finally {
        if (!signal.aborted) {
          scope.loading = false;
          setIsLoading(false);
          if (loadingOlder) {
            scope.loadOlder = false;
            scope.historyUpdates = null;
          }
          if (scope.loadOlder) {
            void loadMessages({ showLoading: false });
          } else if (scope.needsSync) {
            scope.needsSync = false;
            void loadMessages({ showLoading: false });
          } else if (scope.needsRead) {
            scope.needsRead = false;
            void loadMessages({ showLoading: false, readOnly: true });
          }
        }
      }
    },
    [
      conversationId,
      configError,
      identityRevision,
      mergeMessages,
      setOlderBoundary,
      userId,
      confirmVisible,
      ticket,
    ]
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
        void loadMessages({ showLoading: false, readOnly: true });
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
        needsRead: false,
        loadOlder: false,
        loading: false,
        needsSync: false,
        refreshPhotos: photoIds.current.size > 0,
        deleting: new Set(),
        permission: null,
      };
      foreground.current = scope;
      setLiveError("");
      setHistoryStatus(history.current ? "ready" : null);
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
    if (!permission || scope.deleting.has(messageId)) return false;
    const photo = messages.find(item => item.id === messageId);
    if (!photoDeleteDeadline(photo, userId, conversationId)) return false;
    const { signal } = scope.controller;
    scope.deleting.add(messageId);
    try {
      const message = await deleteChatPhoto(
        conversationId,
        messageId,
        signal,
        permission.accessToken
      );
      if (signal.aborted || scope.permission !== permission) return false;
      mergeMessages([message]);
      return true;
    } finally {
      scope.deleting.delete(messageId);
    }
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
      members={room?.members}
      partnerId={
        room?.kind !== "GROUP" && otherMembers.length === 1 && otherMembers[0].available === true
          ? otherMembers[0].id
          : null
      }
      initialMessages={displayedMessages}
      onViewableItemsChanged={onViewableItemsChanged}
      isLoading={isLoading}
      historyStatus={historyStatus}
      onLoadOlder={() => loadMessages({ showLoading: false, older: true })}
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
