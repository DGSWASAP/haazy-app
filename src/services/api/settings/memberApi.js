import { request } from "../api";

const member = "/api/users/me";
const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const validId = value => Number.isSafeInteger(value) && value > 0;
export const INQUIRY_LABELS = { OPEN: "접수", ANSWERED: "답변 완료", CLOSED: "종료" };

function inquiry(value) {
  if (
    !validId(value?.id) ||
    typeof value.title !== "string" ||
    typeof value.content !== "string" ||
    !Object.hasOwn(INQUIRY_LABELS, value.status) ||
    (value.answer != null && typeof value.answer !== "string")
  )
    throw new Error("문의 정보를 확인하지 못했습니다.");
  return value;
}

function pagination(page, size) {
  if (
    !Number.isSafeInteger(page) ||
    page < 0 ||
    !Number.isSafeInteger(size) ||
    size < 1 ||
    size > 100
  )
    throw new Error("조회할 페이지를 확인해주세요.");
}

export async function listMyInquiries({ page = 0, size = 20 } = {}, token, signal) {
  pagination(page, size);
  const value = await request(`${member}/inquiries`, token, { query: { page, size }, signal });
  if (
    !Array.isArray(value?.content) ||
    value.page !== page ||
    value.size !== size ||
    !Number.isSafeInteger(value.totalPages) ||
    value.totalPages < 0 ||
    !Number.isSafeInteger(value.totalElements) ||
    value.totalElements < 0
  )
    throw new Error("문의 목록을 확인하지 못했습니다.");
  return { ...value, content: value.content.map(inquiry) };
}

export async function getMyInquiry(id, token, signal) {
  if (!validId(id)) throw new Error("문의 번호를 확인해주세요.");
  const value = inquiry(await request(`${member}/inquiries/${id}`, token, { signal }));
  if (value.id !== id) throw new Error("다른 문의의 응답을 받았습니다.");
  return value;
}

export async function createInquiry({ requestId, title, content }, token, signal) {
  if (
    !UUID.test(requestId || "") ||
    typeof title !== "string" ||
    !title.trim() ||
    title.length > 100 ||
    typeof content !== "string" ||
    !content.trim() ||
    content.length > 5000
  )
    throw new Error("문의 제목은 1~100자, 내용은 1~5,000자로 입력해주세요.");
  const body = { requestId, title: title.trim(), content: content.trim() };
  const value = inquiry(
    await request(`${member}/inquiries`, token, { method: "POST", body, signal })
  );
  if (value.title !== body.title || value.content !== body.content)
    throw new Error("문의 접수 결과를 확인하지 못했습니다. 같은 내용으로 재시도해주세요.");
  return value;
}
