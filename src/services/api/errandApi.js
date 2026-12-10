import { ApiError, request } from "./api";
export function listErrands({ keyword, categoryId, page = 0, size = 20 } = {}, token, signal) {
  return request("/api/errands", token, { query: { keyword, categoryId, page, size }, signal });
}
export function listMyErrands({ page = 0, size = 20 } = {}, token, signal) {
  return request("/api/errands/me", token, { query: { page, size }, signal });
}
export function getErrand(errandId, token, signal) {
  return request(`/api/errands/${encodeURIComponent(errandId)}`, token, { signal });
}
export function acceptErrand(errandId, token) {
  return request(`/api/errands/${encodeURIComponent(errandId)}/accept`, token, {
    method: "POST",
    body: {},
  });
}
function fields({ requesterId, categoryId, title, content, price }) {
  return { requesterId, categoryId, title, content, price };
}
export function createErrand(body, token) {
  return request("/api/errands", token, { method: "POST", body: fields(body) });
}
export function updateErrand(errandId, body, token) {
  return request(`/api/errands/${encodeURIComponent(errandId)}`, token, {
    method: "PATCH",
    body: fields(body),
  });
}
export function deleteErrand(errandId, token) {
  return request(`/api/errands/${encodeURIComponent(errandId)}`, token, { method: "DELETE" });
}

const getList = result => {
  if (Array.isArray(result)) return result;
  if (Array.isArray(result?.content)) return result.content;
  if (Array.isArray(result?.items)) return result.items;
  if (Array.isArray(result?.errands)) return result.errands;
  if (Array.isArray(result?.data)) return result.data;
  return [];
};

const firstString = (...values) => values.find(value => typeof value === "string" && value.trim())?.trim();

export function normalizeErrandForMatch(value) {
  if (!value || typeof value !== "object") return null;
  const title = firstString(value.title, value.name, value.taskTitle);
  if (!title) return null;
  const requester = value.requester || value.author || value.writer || value.user || {};
  const from = firstString(
    value.requesterName,
    value.authorName,
    value.writerName,
    value.userName,
    value.nickname,
    requester.displayName,
    requester.nickname,
    requester.name
  ) || ((value.requesterId ?? requester.id) != null
    ? `사용자 ${value.requesterId ?? requester.id}`
    : "");
  const price = value.price ?? value.reward ?? value.points ?? value.point;
  return {
    id: value.id == null ? null : String(value.id),
    title,
    content: firstString(value.content, value.description, value.body) || "",
    from: from || "",
    price: price == null ? "" : String(price),
    imageUrl: firstString(value.imageUrl, value.thumbnailUrl, value.image, value.profileImageUrl, requester.imageUrl, requester.profileImageUrl),
    status: firstString(value.status, value.state) || "",
    raw: value,
  };
}

export function isAvailableErrand(errand) {
  const status = String(errand?.status || "").toUpperCase();
  if (!status) return true;
  return ["OPEN", "RECRUITING", "AVAILABLE", "모집중", "모집"].includes(status);
}

/**
 * Draw endpoint contract for the backend:
 * POST /api/errands/random-matching/draw
 * Response: { errand: { id, title, content, price, status, requesterName, imageUrl } }
 * A 409 response means the user has already drawn today.
 * Until that endpoint ships, the client selects from the live /api/errands feed.
 */
export async function drawRandomErrand({ signal } = {}) {
  try {
    const result = await request("/api/errands/random-matching/draw", undefined, {
      method: "POST",
      body: {},
      signal,
    });
    if (result?.alreadyDrawn || ["ALREADY_DRAWN", "DRAWN_TODAY"].includes(String(result?.code || result?.status || "").toUpperCase())) {
      return { alreadyDrawn: true, errand: null };
    }
    const errand = normalizeErrandForMatch(result?.errand || result?.result || result);
    if (!errand) throw new Error("랜덤 매칭 응답에 심부름 정보가 없습니다.");
    return { alreadyDrawn: false, errand, source: "draw-endpoint" };
  } catch (error) {
    if (error instanceof ApiError && error.status === 409) {
      return { alreadyDrawn: true, errand: null };
    }
    if (!(error instanceof ApiError) || error.status !== 404) throw error;
  }

  const result = await listErrands({ page: 0, size: 100 }, undefined, signal);
  const candidates = getList(result)
    .map(normalizeErrandForMatch)
    .filter(errand => errand && isAvailableErrand(errand));
  if (!candidates.length) throw new Error("지금 뽑을 수 있는 심부름이 없습니다.");
  const errand = candidates[Math.floor(Math.random() * candidates.length)];
  return { alreadyDrawn: false, errand, source: "live-errand-feed" };
}

export function normalizeErrandList(result) {
  return getList(result).map(item => {
    const errand = normalizeErrandForMatch(item);
    return errand ? { ...errand, raw: item } : null;
  }).filter(Boolean);
}
