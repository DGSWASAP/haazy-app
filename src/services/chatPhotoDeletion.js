import { chatTimestamp } from "./chatTimestamp";

const FIVE_MINUTES = 5 * 60 * 1000;

// UI and request guard only. The server still owns authorization and expiry.
export function photoDeleteDeadline(message, ownerId, roomId, now = Date.now()) {
  if (
    !ownerId ||
    !roomId ||
    message?.from !== "user" ||
    message.senderId !== ownerId ||
    message.chatRoomId !== roomId ||
    !/^[1-9]\d*$/.test(message.id) ||
    message.kind !== "PHOTO" ||
    !message.photo ||
    message.photo.deletedAt
  )
    return null;
  const created = chatTimestamp(message.createdAt);
  if (created === null || created > now || now - created >= FIVE_MINUTES) return null;
  return created + FIVE_MINUTES;
}
