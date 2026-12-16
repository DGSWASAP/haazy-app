import { chatTimestamp } from "./chatTimestamp";

const SEOUL_OFFSET_MS = 9 * 60 * 60 * 1000;
const twoDigits = number => String(number).padStart(2, "0");

export function chatLabels(value) {
  const stamp = chatTimestamp(value);
  if (stamp === null) return null;
  const local = new Date(stamp + SEOUL_OFFSET_MS);
  const hour = local.getUTCHours();
  const shortDate = `${local.getUTCMonth() + 1}월 ${local.getUTCDate()}일`;
  return {
    shortDate,
    date: `${local.getUTCFullYear()}년 ${shortDate} ${"일월화수목금토"[local.getUTCDay()]}요일`,
    time: `${hour < 12 ? "오전" : "오후"} ${twoDigits(hour % 12 || 12)}:${twoDigits(local.getUTCMinutes())}`,
  };
}

// Legacy participants and senderUsername can contain email addresses.
export function chatSenders(members = []) {
  const byId = new Map();
  const names = new Map();
  for (const member of members) {
    byId.set(member.id, member);
    if (member.available === false) continue;
    const name = member.nickname?.trim();
    if (name) names.set(name, (names.get(name) || 0) + 1);
  }
  return message => {
    const id = message.senderId;
    const member = byId.get(id);
    if (message.senderAvailable === false || member?.available === false)
      return { label: "탈퇴한 사용자" };
    const name = typeof message.senderNickname === "string" && message.senderNickname.trim();
    const nickname = name || member?.nickname?.trim();
    if (!id || !nickname || nickname === "참가자 정보 미제공" || nickname === "발신자 정보 없음")
      return { label: name || "발신자 정보 없음" };
    return {
      id,
      label: names.get(nickname) > 1 ? `${nickname} · 회원 번호 ${id}` : nickname,
      avatarId:
        message.senderAvatarId && message.senderAvatarId !== "default"
          ? message.senderAvatarId
          : member?.avatarId,
    };
  };
}
