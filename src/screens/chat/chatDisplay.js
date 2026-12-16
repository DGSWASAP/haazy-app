import { compareChatIds } from "../../services/api/chat/chatApi";

function sameFields(before, after, compareNested) {
  if (before === after) return true;
  if (!before || !after) return false;
  const keys = Object.keys(before);
  return (
    keys.length === Object.keys(after).length &&
    keys.every(
      key =>
        Object.hasOwn(after, key) &&
        (before[key] === after[key] || compareNested?.(key, before[key], after[key]))
    )
  );
}

function sameMembers(before, after) {
  return (
    Array.isArray(before) &&
    Array.isArray(after) &&
    before.length === after.length &&
    before.every((member, index) => sameFields(member, after[index]))
  );
}

function sameRoomField(key, before, after) {
  if (key === "members") return sameMembers(before, after);
  return key === "participants" && sameFields(before, after);
}

// 조회 결과와 순서가 모두 같을 때만 기존 목록과 행의 참조를 유지한다.
export function retainRoomList(previous, incoming) {
  return previous.length === incoming.length &&
    previous.every((room, index) => sameFields(room, incoming[index], sameRoomField))
    ? previous
    : incoming;
}

// 방 목록 미리보기와 내 읽음 위치는 메시지 화면의 렌더링 상태에 보관하지 않는다.
export function roomForDisplay(previous, { id, name, kind, members }) {
  if (
    previous &&
    previous.id === id &&
    previous.name === name &&
    previous.kind === kind &&
    sameMembers(previous.members, members)
  )
    return previous;
  return { id, name, kind, members };
}

export function sameChatMessage(before, after) {
  // 같은 revision에도 발신자의 닉네임·탈퇴 상태는 달라질 수 있다.
  if (!before || before.revision !== after.revision) return false;
  return sameFields(before, after, (key, a, b) => key === "photo" && sameFields(a, b));
}

export function readByEveryone(members) {
  let through = null;
  for (const member of members) {
    const id = String(member.lastReadMessageId ?? 0);
    if (id === "0") return id;
    if (through == null || compareChatIds(id, through) < 0) through = id;
  }
  return through;
}

export function withReadReceipts(messages, through) {
  if (through == null || through === "0") return messages;
  return messages.map(message =>
    message.from === "user" && compareChatIds(through, message.id) >= 0
      ? { ...message, isRead: true }
      : message
  );
}
