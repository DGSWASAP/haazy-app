import { request } from "../api";
import { positiveId } from "../id";
import { integerJson } from "../integerJson";

function notice(value, detail = false) {
  if (
    typeof value?.title !== "string" ||
    !value.title.trim() ||
    (detail && typeof value.content !== "string") ||
    [value.createdAt, value.updatedAt].some(
      date => typeof date !== "string" || !Number.isFinite(Date.parse(date))
    )
  )
    throw new Error("공지 정보를 확인하지 못했습니다.");
  return { ...value, id: positiveId(value.id) };
}

export async function listNotices({ page = 0, size = 20 } = {}, token, signal) {
  if (
    !Number.isSafeInteger(page) ||
    page < 0 ||
    !Number.isSafeInteger(size) ||
    size < 1 ||
    size > 100
  )
    throw new Error("공지 목록 페이지를 확인해주세요.");
  const value = await request("/api/notices", token, {
    query: { page, size },
    signal,
    json: integerJson,
  });
  if (
    !Array.isArray(value?.content) ||
    value.page !== page ||
    value.size !== size ||
    !Number.isSafeInteger(value.totalPages) ||
    value.totalPages < 0 ||
    !Number.isSafeInteger(value.totalElements) ||
    value.totalElements < 0 ||
    typeof value.hasNext !== "boolean"
  )
    throw new Error("공지 목록을 확인하지 못했습니다.");
  return { ...value, content: value.content.map(item => notice(item)) };
}

export async function getNotice(noticeId, token, signal) {
  const id = positiveId(noticeId);
  const value = notice(
    await request(`/api/notices/${id}`, token, { signal, json: integerJson }),
    true
  );
  if (value.id !== id) throw new Error("다른 공지의 응답을 받았습니다.");
  return value;
}

async function write(id, { title, content }, token, signal) {
  if (
    typeof title !== "string" ||
    !title.trim() ||
    title.length > 100 ||
    typeof content !== "string" ||
    !content.trim() ||
    content.length > 5000
  )
    throw new Error("공지 제목은 1~100자, 본문은 1~5,000자로 입력해주세요.");
  const body = { title: title.trim(), content: content.trim() };
  const value = notice(
    await request(`/api/admin/notices${id ? `/${id}` : ""}`, token, {
      method: id ? "PUT" : "POST",
      body,
      signal,
      json: integerJson,
    }),
    true
  );
  if ((id && value.id !== id) || value.title !== body.title || value.content !== body.content)
    throw new Error("공지 저장 결과를 확인하지 못했습니다. 목록에서 최신 내용을 확인해주세요.");
  return value;
}
export const createNotice = (draft, token, signal) => write(null, draft, token, signal);
export const updateNotice = (id, draft, token, signal) =>
  write(positiveId(id), draft, token, signal);
export const deleteNotice = (id, token, signal) =>
  request(`/api/admin/notices/${positiveId(id)}`, token, {
    method: "DELETE",
    signal,
    json: integerJson,
  });
