import { Platform } from "react-native";
import { eraseVault, readVault, writeVault } from "./chatVault";
import { withChatBinding } from "./session";

export const supportsHistory = () => ["android", "ios"].includes(Platform?.OS);
const WEEK = 7 * 86400000;
const MAX_ROOMS = 20;
const MAX_MESSAGES = 50;
// Leave headroom for the envelope and base64 in a single Android storage row.
const MAX_BYTES = 512 * 1024;
let active;
let failed = false;
const listeners = new Set();

export function subscribeChatState(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
function emit(event) {
  for (const listener of listeners) listener(event);
}
export function temporarilyUnavailable(error) {
  return (
    (error.status >= 500 && error.status < 600) ||
    (!error.status && ["NETWORK_ERROR", "REQUEST_TIMEOUT"].includes(error.code))
  );
}

export function chatTicket() {
  return active;
}
export function resetChatOwner() {
  active = undefined;
  failed = false;
}

export async function verifyChatOwner(identity, owner) {
  if (!supportsHistory() || !withChatBinding) return;
  if (active?.identity === identity && active.owner === owner) return;
  const ticket = { identity, owner };
  active = ticket;
  try {
    await withChatBinding(identity, async (previous, update) => {
      if (active !== ticket) return;
      if (previous?.owner === owner && previous.id) return;
      if (previous) {
        await update(null);
        await eraseVault();
      }
      await update({ owner, id: require("expo-crypto").randomUUID() });
    });
  } catch {
    if (active === ticket) {
      await clearChatHistory(identity).catch(() => {});
      if (active) return;
      active = undefined;
      failed = true;
      emit("failed");
    }
  }
}

export async function clearChatHistory(identity) {
  if (!supportsHistory() || !withChatBinding) return;
  if (active && active.identity !== identity) return;
  active = undefined;
  failed = true;
  emit("cleared");
  await withChatBinding(identity, async (binding, update) => {
    try {
      if (binding) await update(null);
    } finally {
      await eraseVault();
    }
  });
}

export function chatRequestFailed(identity, error) {
  if (
    !supportsHistory() ||
    error.code === "SESSION_CHANGED" ||
    (active && active.identity !== identity)
  )
    return;
  if (error.status === 401 || error.status === 403) {
    clearChatHistory(identity).catch(() => emit("failed"));
  } else if (temporarilyUnavailable(error)) emit("offline");
}

function fresh(at) {
  const age = Date.now() - at;
  return Number.isFinite(age) && age >= 0 && age < WEEK;
}
function prune(rooms) {
  const encoder = new TextEncoder();
  let remaining = MAX_BYTES;
  return rooms
    .filter(room => fresh(room.at))
    .slice(0, MAX_ROOMS)
    .map(room => {
      const messages = room.messages.filter(item => fresh(item.at)).slice(-MAX_MESSAGES);
      const size = encoder.encode(JSON.stringify({ ...room, messages })).length;
      if (size <= remaining) {
        remaining -= size;
        return { ...room, messages };
      }
      // Preserve room navigation even when a long conversation exhausts the body budget.
      return { ...room, messages: [] };
    });
}

export async function offlineRooms(identity) {
  if (!supportsHistory() || failed || !withChatBinding) return [];
  return (
    (await withChatBinding(identity, async binding => {
      if (!binding?.id || !Number.isSafeInteger(binding.owner) || binding.owner <= 0) return [];
      const saved = await readVault(binding.id);
      const rooms = prune(saved);
      if (JSON.stringify(rooms) !== JSON.stringify(saved)) await writeVault(binding.id, rooms);
      return rooms;
    })) ?? []
  );
}

function safeText(value, limit) {
  if (
    typeof value !== "string" ||
    /https?:\/\/|data:|file:|content:|bearer\s|eyJ[\w-]+\.|(?:token|signature|credential)=/i.test(
      value
    )
  )
    return "";
  return value.slice(0, limit);
}

async function save(ticket, change) {
  if (!ticket || ticket !== active) return;
  try {
    await withChatBinding(ticket.identity, async binding => {
      if (active !== ticket || binding?.owner !== ticket.owner) return;
      try {
        const saved = await readVault(binding.id);
        const next = prune(change(prune(saved)));
        if (active !== ticket) return;
        if (JSON.stringify(saved) !== JSON.stringify(next)) await writeVault(binding.id, next);
        failed = false;
      } catch {
        await eraseVault().catch(() => {});
        throw new Error("채팅 저장 실패");
      }
    });
  } catch {
    if (active === ticket) {
      failed = true;
      emit("failed");
    }
  }
}

export function saveRoomList(ticket, list, complete) {
  if (complete && ticket?.recovery)
    ticket.recovery.listed = new Set(list.slice(0, MAX_ROOMS).map(room => room.id));
  return save(ticket, rooms => {
    const entries = list.slice(0, MAX_ROOMS).map(({ id, name }) => {
      const previous = rooms.find(room => room.id === id);
      const label = safeText(name, 100) || "채팅방";
      if (previous?.name === label && Date.now() - previous.at < 3600000) return previous;
      return { id, name: label, at: Date.now(), messages: previous?.messages ?? [] };
    });
    return complete
      ? entries
      : [...entries, ...rooms.filter(room => !entries.some(row => row.id === room.id))];
  });
}

export function saveRoom(ticket, room, messages) {
  ticket?.recovery?.skip.add(room.id);
  return save(ticket, rooms => {
    const at = Date.now();
    const rows = messages.slice(-MAX_MESSAGES).map(item => ({
      id: item.id,
      at,
      mine: item.from === "user",
      sender: safeText(item.senderNickname, 40),
      text:
        item.kind === "PHOTO"
          ? item.photo?.deletedAt
            ? "삭제된 사진"
            : "사진은 온라인에서 볼 수 있어요."
          : (item.kind === "TEXT" && safeText(item.text, 1000)) || "온라인에서 확인해주세요.",
    }));
    // Replace the complete recent window. Never merge an old cached row into live state.
    return [
      { id: room.id, name: safeText(room.name, 100) || "채팅방", at, messages: rows },
      ...rooms.filter(row => row.id !== room.id),
    ];
  });
}

export function forgetRoom(ticket, id) {
  ticket?.recovery?.skip.add(id);
  return save(ticket, rooms => rooms.filter(room => room.id !== id));
}

// A forward cursor cannot see edited or removed IDs. Refresh only previously opened
// rooms, one at a time, and let any newer foreground snapshot win.
export async function refreshSavedRooms(accessToken, signal, fetchPage) {
  const ticket = active;
  if (!ticket || signal.aborted || (ticket.recovery && !ticket.recovery.signal.aborted)) return;
  const recovery = { signal, skip: new Set(), listed: null };
  ticket.recovery = recovery;
  const canRefresh = id =>
    !signal.aborted && !recovery.skip.has(id) && (!recovery.listed || recovery.listed.has(id));
  try {
    const rooms = await offlineRooms(ticket.identity);
    for (const room of rooms) {
      if (ticket !== active || signal.aborted) return;
      if (!room.messages.length || !canRefresh(room.id)) continue;
      try {
        const rows = await fetchPage({ conversationId: room.id, accessToken, signal });
        if (canRefresh(room.id))
          await saveRoom(
            ticket,
            room,
            rows.map(item => ({
              ...item,
              from: item.senderId === String(ticket.owner) ? "user" : "other",
            }))
          );
      } catch (error) {
        if (signal.aborted) return;
        if (error.status === 404) {
          if (canRefresh(room.id)) await forgetRoom(ticket, room.id);
        } else {
          chatRequestFailed(ticket.identity, error);
          return;
        }
      }
    }
  } finally {
    if (ticket.recovery === recovery) delete ticket.recovery;
  }
}
