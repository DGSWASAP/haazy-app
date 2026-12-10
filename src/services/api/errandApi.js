import { parse } from "lossless-json";
import { request } from "./api";
export function listErrands({ keyword, categoryId, page = 0, size = 20 } = {}, token, signal) {
  return request("/api/errands", token, { query: { keyword, categoryId, page, size }, signal });
}
export function listMyErrands({ page = 0, size = 20 } = {}, token, signal) {
  return request("/api/errands/me", token, { query: { page, size }, signal });
}
export function getErrand(errandId, token, signal) {
  return request(`/api/errands/${encodeURIComponent(errandId)}`, token, { signal });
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

function requestErrandData(path, token, options) {
  return request(path, token, {
    ...options,
    parseJson: text =>
      parse(text, undefined, {
        parseNumber(source) {
          const number = Number(source);
          return !Number.isSafeInteger(number) && /^\d+$/.test(source) ? source : number;
        },
      }),
  });
}

function positiveId(value) {
  const id = String(value);
  if (
    ["number", "string"].includes(typeof value) &&
    /^[1-9]\d{0,18}$/.test(id) &&
    (typeof value !== "number" || Number.isSafeInteger(value)) &&
    (id.length < 19 || id <= "9223372036854775807")
  ) {
    return id;
  }
  return null;
}

async function* errandPages(path, pageField, token, signal) {
  let totalPages = 1;
  for (let page = 0; page < totalPages; page += 1) {
    if (signal?.aborted) return;
    const result = await requestErrandData(path, token, { query: { page, size: 100 }, signal });
    if (
      !Array.isArray(result?.content) ||
      result[pageField] !== page ||
      !Number.isSafeInteger(result.totalPages) ||
      result.totalPages < 0 ||
      (result.hasNext !== undefined && result.hasNext !== (page + 1 < result.totalPages))
    ) {
      throw new Error("페이지 정보를 확인하지 못했어요. 다시 시도해주세요.");
    }
    yield result.content;
    totalPages = page === 0 ? result.totalPages : Math.min(totalPages, result.totalPages);
  }
}

export async function drawRandomErrand(token, signal) {
  const { id } = (await requestErrandData("/api/users/me", token, { signal })) ?? {};
  const ownId = positiveId(id);
  if (!ownId) throw new Error("로그인한 사용자를 확인하지 못했어요.");

  const excludedUsers = new Set([ownId]);
  for await (const entries of errandPages("/api/users/me/blocks", "page", token, signal)) {
    for (const entry of entries) {
      const blockedId = positiveId(entry?.userId);
      if (!blockedId) throw new Error("차단한 사용자를 확인하지 못했어요.");
      excludedUsers.add(blockedId);
    }
  }

  const applied = new Set();
  for await (const entries of errandPages("/api/errands/me/applications", "page", token, signal)) {
    for (const entry of entries) {
      const errandId = positiveId(entry?.errandId);
      if (!errandId || !["APPLIED", "WITHDRAWN", "SELECTED", "REJECTED"].includes(entry.status)) {
        throw new Error("내 심부름 신청 내역을 확인하지 못했어요.");
      }
      if (entry.status === "APPLIED") applied.add(errandId);
    }
  }

  function isEligible(item) {
    const errandId = positiveId(item?.id);
    const requesterId = positiveId(item?.requesterId);
    return (
      errandId &&
      requesterId &&
      item.status === "MATCHING" &&
      item.performerId == null &&
      !excludedUsers.has(requesterId) &&
      !applied.has(errandId)
    );
  }

  const candidates = new Set();
  for await (const entries of errandPages("/api/errands", "number", token, signal)) {
    for (const item of entries) {
      const errandId = positiveId(item?.id);
      if (isEligible(item)) candidates.add(errandId);
      else candidates.delete(errandId);
    }
  }

  const ids = [...candidates];
  while (ids.length) {
    if (signal?.aborted) return null;
    const index = Math.floor(Math.random() * ids.length);
    const errandId = ids[index];
    ids[index] = ids[ids.length - 1];
    ids.pop();
    try {
      const item = await requestErrandData(`/api/errands/${errandId}`, token, { signal });
      if (positiveId(item?.id) !== errandId) throw new Error("다른 심부름의 상세 정보를 받았어요.");
      if (isEligible(item)) {
        const errand = normalizeErrandForMatch(item);
        if (!errand) throw new Error("심부름 상세 정보를 확인하지 못했어요.");
        return errand;
      }
    } catch (error) {
      if (error.status !== 404) throw error;
    }
  }
  return null;
}

export async function applyToErrand(errandId, requestId, token, signal) {
  const id = positiveId(errandId);
  if (!id) throw new Error("신청할 심부름을 확인하지 못했어요.");
  const result = await requestErrandData(`/api/errands/${id}/applications`, token, {
    method: "POST",
    body: { requestId },
    signal,
  });
  if (positiveId(result?.errandId) !== id || result.status !== "APPLIED") {
    throw new Error("심부름 신청 결과를 확인하지 못했어요.");
  }
}

export function normalizeErrandList(result) {
  return getList(result).map(item => {
    const errand = normalizeErrandForMatch(item);
    return errand ? { ...errand, raw: item } : null;
  }).filter(Boolean);
}
