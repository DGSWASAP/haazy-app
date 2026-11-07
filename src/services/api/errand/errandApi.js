import { request } from "../api";
export async function listErrands(
  { keyword, categoryId, page = 0, size = 20 } = {},
  token,
  signal
) {
  return readPage(
    await request("/api/errands", token, { query: { keyword, categoryId, page, size }, signal }),
    page
  );
}
export async function listMyErrands({ page = 0, size = 20 } = {}, token, signal) {
  return readPage(await request("/api/errands/me", token, { query: { page, size }, signal }), page);
}
export async function listMyErrandsHistory({ page = 0, size = 20 } = {}, token, signal) {
  return readPage(
    await request("/api/errands/me/history", token, { query: { page, size }, signal }),
    page
  );
}
export async function getErrand(errandId, token, signal) {
  return normalizeErrand(
    await request(`/api/errands/${encodeURIComponent(errandId)}`, token, { signal })
  );
}
export function normalizeErrand(item) {
  if (
    !item ||
    !/^[1-9]\d*$/.test(String(item.id)) ||
    typeof item.title !== "string" ||
    !Number.isSafeInteger(item.price) ||
    item.price < 0
  )
    throw new Error("심부름 정보가 올바르지 않습니다.");
  return { ...item, id: String(item.id) };
}
export function getErrandRole(item, currentUserId) {
  if (!Number.isSafeInteger(currentUserId) || currentUserId <= 0) return null;
  if (item.requesterId === currentUserId) return "requested";
  if (item.performerId === currentUserId) return "performed";
  return null;
}
function readPage(response, requestedPage) {
  if (Array.isArray(response))
    return {
      content: response.map(normalizeErrand),
      number: 0,
      totalPages: 1,
      totalElements: response.length,
    };
  if (
    !Array.isArray(response?.content) ||
    !Number.isInteger(response.totalPages) ||
    response.totalPages < 0 ||
    (response.number !== undefined && (!Number.isInteger(response.number) || response.number < 0))
  )
    throw new Error("심부름 목록 응답이 올바르지 않습니다.");
  return {
    ...response,
    content: response.content.map(normalizeErrand),
    number: response.number ?? requestedPage,
  };
}
function fields({ categoryId, title, content, price }) {
  if (!Number.isSafeInteger(categoryId) || categoryId < 0)
    throw new Error("유효한 카테고리를 선택해주세요.");
  if (typeof title !== "string" || !title.trim() || title.trim().length > 100)
    throw new Error("제목은 1~100자로 입력해주세요.");
  if (!Number.isInteger(price) || price < 0 || price > 2147483647)
    throw new Error("보상은 0 이상의 유효한 정수로 입력해주세요.");
  if (content !== undefined && typeof content !== "string")
    throw new Error("상세 내용은 글자로 입력해주세요.");
  return { categoryId, title: title.trim(), content, price };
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
