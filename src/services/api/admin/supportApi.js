import { request } from "../api";
import { integerJson } from "../integerJson";
import { positiveId } from "../id";
import { isPageRequest, matchesPage } from "../pagination";

export const REPORT_STATUSES = { PENDING: "대기", RESOLVED: "해결", DISMISSED: "기각" };
export const INQUIRY_STATUSES = { OPEN: "접수", ANSWERED: "답변 완료", CLOSED: "종료" };
const validId = value => Number.isSafeInteger(value) && value > 0;
const text = value => typeof value === "string";
function invalid() {
  throw new Error("신고·문의 정보를 확인해주세요.");
}
function inquiry(value) {
  if (
    !validId(value?.id) ||
    !text(value.title) ||
    !text(value.content) ||
    !Object.hasOwn(INQUIRY_STATUSES, value.status) ||
    (value.answer != null && !text(value.answer))
  )
    invalid();
  return value;
}
function profile(value, expectedId) {
  if (value == null) return null;
  const id = positiveId(value.id);
  if (
    (expectedId != null && id !== positiveId(expectedId)) ||
    !text(value.nickname) ||
    !value.nickname.trim() ||
    (value.avatarId != null && !text(value.avatarId))
  )
    invalid();
  return { id, nickname: value.nickname, avatarId: value.avatarId };
}
function report(value) {
  const item = value?.report;
  if (
    !text(item?.targetType) ||
    !text(item.reason) ||
    !Object.hasOwn(REPORT_STATUSES, item.status) ||
    (value.resolutionNote != null && !text(value.resolutionNote))
  )
    invalid();
  positiveId(item.id);
  return {
    ...item,
    targetId: positiveId(item.targetId),
    containerId: item.containerId == null ? null : positiveId(item.containerId),
    reporter: profile(value.reporter, value.reporterId),
    targetAuthor: profile(value.targetAuthor, value.targetAuthorId),
    processor: profile(value.processor, value.processedBy),
    reporterId: value.reporterId,
    targetAuthorId: value.targetAuthorId,
    processedBy: value.processedBy,
    resolutionNote: value.resolutionNote ?? "",
  };
}
async function list(kind, { page = 0, size = 20, status } = {}, token, signal) {
  if (
    !isPageRequest(page, size) ||
    (status && (kind !== "reports" || !Object.hasOwn(REPORT_STATUSES, status)))
  )
    invalid();
  const result = await request(`/api/admin/${kind}`, token, {
    json: integerJson,
    query: { page, size, status: status || undefined },
    signal,
  });
  if (!matchesPage(result, page, size)) invalid();
  return { ...result, content: result.content.map(kind === "reports" ? report : inquiry) };
}
export const listAdminReports = (options, token, signal) => list("reports", options, token, signal);
export const listAdminInquiries = (options, token, signal) =>
  list("inquiries", options, token, signal);

export async function getAdminReport(id, token, signal) {
  const key = positiveId(id);
  const value = await request(`/api/admin/reports/${key}`, token, { signal, json: integerJson });
  const item = report(value?.summary);
  if (
    positiveId(item.id) !== key ||
    typeof value.target?.available !== "boolean" ||
    (value.target.title != null && !text(value.target.title)) ||
    (value.target.text != null && !text(value.target.text))
  )
    invalid();
  return { ...item, target: value.target };
}
export async function listReportMessages(reportId, page, signal) {
  if (!isPageRequest(page, 20)) invalid();
  const result = await request(`/api/admin/reports/${positiveId(reportId)}/messages`, undefined, {
    query: { page, size: 20 },
    json: integerJson,
    signal,
  });
  if (!matchesPage(result, page, 20) || typeof result.hasNext !== "boolean") invalid();
  return {
    ...result,
    content: result.content.map(row => {
      if (
        !["TEXT", "PHOTO"].includes(row?.kind) ||
        !text(row.content) ||
        !text(row.createdAt) ||
        typeof row.photoAvailable !== "boolean"
      )
        invalid();
      return { ...row, id: positiveId(row.id), sender: profile(row.sender) };
    }),
  };
}

export async function getAdminInquiry(id, token, signal) {
  if (!validId(id)) invalid();
  const value = inquiry(await request(`/api/admin/inquiries/${id}`, token, { signal }));
  if (value.id !== id) invalid();
  return value;
}
export async function processReport(id, { status, resolutionNote }, token) {
  const key = positiveId(id);
  if (
    !["RESOLVED", "DISMISSED"].includes(status) ||
    !text(resolutionNote) ||
    resolutionNote.length > 1000
  )
    invalid();
  const value = report(
    await request(`/api/admin/reports/${key}`, token, {
      json: integerJson,
      method: "PATCH",
      body: { status, resolutionNote: resolutionNote.trim() },
    })
  );
  if (positiveId(value.id) !== key) invalid();
  return value;
}
export async function processInquiry(id, { status, answer }, token) {
  if (
    !validId(id) ||
    !Object.hasOwn(INQUIRY_STATUSES, status) ||
    !text(answer) ||
    answer.length > 5000 ||
    (status === "ANSWERED" && !answer.trim())
  )
    invalid();
  const value = inquiry(
    await request(`/api/admin/inquiries/${id}`, token, {
      method: "PATCH",
      body: { status, answer: answer.trim() },
    })
  );
  if (value.id !== id) invalid();
  return value;
}
