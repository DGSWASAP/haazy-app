import { Client, ReconnectionTimeMode } from "@stomp/stompjs";
import { Platform } from "react-native";
import { apiUrl, getValidAccessToken } from "../api";
import { subscribeSession } from "../../session";
import { parseChatJson, toMessage } from "./chatApi";

const READ_RECEIPT_INTERVAL_MS = 150;
const READ_RECEIPT_QUIET_MS = 75;

export function watchChatRooms({
  onUpdate,
  onReady,
  onUnavailable,
  accessToken,
  batchReadReceipts = false,
}) {
  const subscriptions = new Map();
  let roomIds = [];
  let subscriptionTimer;
  let authenticationTimer;
  let needsCatchUp = false;
  let closed = false;
  let readWindow;
  let quietTimer;

  function clearReceipts() {
    if (readWindow === undefined) return;
    clearTimeout(readWindow);
    clearTimeout(quietTimer);
    readWindow = undefined;
    quietTimer = undefined;
  }

  // A room sync checks every member on the server. Check the first receipt at once,
  // then refresh when the burst ends or the window closes, whichever happens first.
  function notifyRead(id) {
    if (!batchReadReceipts || roomIds.length !== 1) return onUpdate(id);
    function flush() {
      const pending = quietTimer !== undefined;
      clearReceipts();
      if (pending && !closed && client.connected && roomIds.includes(id)) notifyRead(id);
    }
    if (readWindow !== undefined) {
      clearTimeout(quietTimer);
      quietTimer = setTimeout(flush, READ_RECEIPT_QUIET_MS);
      return;
    }
    readWindow = setTimeout(flush, READ_RECEIPT_INTERVAL_MS);
    onUpdate(id);
  }

  const client = new Client({
    brokerURL: apiUrl("/ws").replace(/^http(s?):/, "ws$1:"),
    connectionTimeout: 10000,
    reconnectDelay: 1500,
    maxReconnectDelay: 30000,
    reconnectTimeMode: ReconnectionTimeMode.EXPONENTIAL,
    heartbeatIncoming: 10000,
    heartbeatOutgoing: 10000,
    // React Native may strip the trailing STOMP null terminator from text frames.
    appendMissingNULLonIncoming: Platform.OS !== "web",
    async beforeConnect() {
      try {
        const token = await getValidAccessToken(accessToken);
        if (!closed) client.connectHeaders = { Authorization: `Bearer ${token}` };
      } catch (error) {
        if (closed) return;
        onUnavailable();
        await client.deactivate();
        if (!closed && error.status !== 401)
          authenticationTimer = setTimeout(() => client.activate(), 5000);
      }
    },
    onConnect() {
      needsCatchUp = true;
      subscribeRooms();
    },
    onStompError() {
      clearReceipts();
      if (!closed) onUnavailable();
    },
    onWebSocketClose() {
      clearReceipts();
      clearTimeout(subscriptionTimer);
      subscriptionTimer = undefined;
      subscriptions.clear();
      if (!closed) onUnavailable();
    },
  });

  function subscribeRooms() {
    if (closed || !client.connected || subscriptionTimer !== undefined) return;
    for (const [id, pair] of subscriptions) {
      if (roomIds.includes(id)) continue;
      pair.forEach(subscription => subscription.unsubscribe());
      subscriptions.delete(id);
    }

    const id = roomIds.find(roomId => !subscriptions.has(roomId));
    if (!id) {
      if (needsCatchUp) {
        needsCatchUp = false;
        clearReceipts();
        onReady();
      }
      return;
    }

    const topic = `/topic/chat.${id}`;
    subscriptions.set(id, [
      client.subscribe(topic, frame => {
        if (closed || !roomIds.includes(id)) return;
        let message;
        try {
          message = toMessage(parseChatJson(frame.body), id);
        } catch {
          return;
        }
        // A real message (including a photo revision) always syncs immediately.
        clearReceipts();
        onUpdate(id, message);
      }),
      client.subscribe(`${topic}.reads`, frame => {
        if (closed || !roomIds.includes(id)) return;
        let receipt;
        try {
          receipt = parseChatJson(frame.body);
        } catch {
          return;
        }
        if (String(receipt?.chatRoomId) === id) notifyRead(id);
      }),
    ]);
    needsCatchUp = true;
    // Two subscriptions per room. Stay below the server's 20 subscriptions per second.
    subscriptionTimer = setTimeout(() => {
      subscriptionTimer = undefined;
      subscribeRooms();
    }, 125);
  }

  function close() {
    if (closed) return;
    closed = true;
    clearReceipts();
    clearTimeout(authenticationTimer);
    clearTimeout(subscriptionTimer);
    unsubscribeSession();
    void client.deactivate({ force: true });
  }

  const unsubscribeSession = subscribeSession((_, event) => {
    if (event.reason !== "refresh") close();
  });
  client.activate();
  return {
    setRooms(ids) {
      if (ids.length !== 1 || ids[0] !== roomIds[0]) clearReceipts();
      roomIds = ids;
      subscribeRooms();
    },
    close,
  };
}
