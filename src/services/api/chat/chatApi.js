import { BASE_URL } from "../../../constants/api";
import { ApiError, request } from "../api";

export const CHAT_SEND_UNAVAILABLE_REASON = "메시지 전송은 준비 중입니다.";

function roomId(value) {
  if (
    (typeof value === "number" && !Number.isSafeInteger(value)) ||
    !/^[1-9]\d*$/.test(String(value))
  )
    throw new Error("채팅방 정보를 확인해주세요.");
  return String(value);
}
function timestamp(value) {
  if (value == null) return null;
  if (typeof value !== "string" || !Number.isFinite(Date.parse(value)))
    throw new Error("채팅 시각 정보가 올바르지 않습니다.");
  return value;
}
function toConversation(raw) {
  if (
    !raw ||
    typeof raw.name !== "string" ||
    (raw.participants != null &&
      (!Array.isArray(raw.participants) ||
        raw.participants.some(
          value => typeof value !== "string" || !value.trim() || value.length > 254
        )))
  )
    throw new Error("채팅방 응답이 올바르지 않습니다.");
  return {
    id: roomId(raw.id),
    name: raw.name || "채팅방",
    participants: raw.participants == null ? null : [...raw.participants],
    createdAt: timestamp(raw.createdAt),
    avatar: null,
    lastMessage: null,
    unread: null,
    updatedAt: null,
  };
}
function toMessage(raw, conversationId) {
  if (
    !raw ||
    String(raw.chatRoomId) !== conversationId ||
    typeof raw.content !== "string" ||
    typeof raw.username !== "string"
  )
    throw new Error("메시지 응답이 올바르지 않습니다.");
  return {
    id: roomId(raw.id),
    chatRoomId: conversationId,
    text: raw.content,
    senderUsername: raw.username,
    from: "unknown",
    createdAt: timestamp(raw.createdAt),
    readAt: null,
    imageUrl: null,
  };
}
export function getChatApiConfigError() {
  return !BASE_URL || BASE_URL === "https://api.example.com"
    ? "채팅 서버에 연결할 수 없습니다."
    : null;
}
export async function fetchConversations({ accessToken, signal } = {}) {
  const response = await request("/api/chat/rooms/my", accessToken, { signal });
  if (!Array.isArray(response)) throw new Error("채팅방 목록 응답이 올바르지 않습니다.");
  return response.map(toConversation);
}
export async function getChatRoom(conversationId, accessToken, signal) {
  const id = roomId(conversationId);
  const room = toConversation(await request(`/api/chat/rooms/${id}`, accessToken, { signal }));
  if (room.id !== id) throw new Error("다른 채팅방의 응답을 받았습니다.");
  return room;
}
export async function fetchChatMessages({ conversationId, accessToken, signal }) {
  const id = roomId(conversationId);
  const response = await request(`/api/chat/rooms/${id}/messages`, accessToken, { signal });
  if (!Array.isArray(response)) throw new Error("메시지 목록 응답이 올바르지 않습니다.");
  return response.map(message => toMessage(message, id));
}
export async function createChatRoom({ name, participants }, accessToken, signal) {
  if (
    typeof name !== "string" ||
    !name.trim() ||
    name.length > 100 ||
    (participants !== undefined &&
      (!Array.isArray(participants) ||
        participants.some(
          value => typeof value !== "string" || !value.trim() || value.length > 254
        ) ||
        new Set(participants).size !== participants.length))
  )
    throw new Error("채팅방 이름과 참가자 정보를 확인해주세요.");
  return toConversation(
    await request("/api/chat/rooms", accessToken, {
      method: "POST",
      signal,
      body: { name, ...(participants === undefined ? {} : { participants }) },
    })
  );
}
export async function addChatParticipant(conversationId, { username }, accessToken, signal) {
  const id = roomId(conversationId);
  if (typeof username !== "string" || !username.trim() || username.length > 254)
    throw new Error("참가자 정보를 확인해주세요.");
  const room = toConversation(
    await request(`/api/chat/rooms/${id}/participants`, accessToken, {
      method: "POST",
      signal,
      body: { username },
    })
  );
  if (room.id !== id) throw new Error("다른 채팅방의 응답을 받았습니다.");
  return room;
}
export async function createChatMessage() {
  // shortcut: 송신 프로토콜·저장 ACK 계약을 받으면 실제 전송으로 연결한다.
  throw new ApiError(CHAT_SEND_UNAVAILABLE_REASON, 0);
}
