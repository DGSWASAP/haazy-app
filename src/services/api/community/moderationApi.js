import { request } from "../api";
import { positiveId } from "../id";
import { integerJson } from "../integerJson";
import { isPageRequest, matchesPage } from "../pagination";

const admin = "/api/admin/community";
const member = "/api/users/me/community-moderation";
const size = 20;
const postPath = postId => `${admin}/posts/${positiveId(postId)}`;

function invalidModeration() {
  throw new Error("게시글 조치 응답을 확인하지 못했습니다.");
}

function notice(value, expectedPostId) {
  const id = positiveId(value?.id);
  const postId = positiveId(value.postId);
  if (
    (expectedPostId != null && postId !== expectedPostId) ||
    typeof value.rule !== "string" ||
    typeof value.reason !== "string" ||
    typeof value.createdAt !== "string" ||
    (value.restoredAt != null &&
      (typeof value.restoredAt !== "string" || typeof value.restoreReason !== "string"))
  )
    invalidModeration();
  return { ...value, id, postId };
}

function review(value, expectedPostId) {
  const record = notice(value?.notice, expectedPostId);
  if (typeof value.canRestore !== "boolean" || (record.restoredAt != null && value.canRestore))
    invalidModeration();
  return {
    ...value,
    notice: record,
    hiddenBy: positiveId(value.hiddenBy),
    restoredBy: value.restoredBy == null ? null : positiveId(value.restoredBy),
  };
}

async function history(path, convert, { page = 0, postId } = {}, token, signal) {
  if (!isPageRequest(page, size)) invalidModeration();
  const expectedPostId = postId == null ? undefined : positiveId(postId);
  const query = { page, size, postId: expectedPostId };
  const result = await request(path, token, { query, signal, json: integerJson });
  if (!matchesPage(result, page, size) || typeof result.hasNext !== "boolean") invalidModeration();
  return { ...result, content: result.content.map(item => convert(item, expectedPostId)) };
}

export const listModeration = (options, token, signal) =>
  history(`${admin}/moderation`, review, options, token, signal);

export const listMyModeration = (options, token, signal) =>
  history(member, notice, options, token, signal);

export async function inspectModeratedPost(postId, token, signal) {
  const result = await request(postPath(postId), token, { signal, json: integerJson });
  if (
    typeof result?.title !== "string" ||
    typeof result.content !== "string" ||
    typeof result.hidden !== "boolean" ||
    !Array.isArray(result.photoIds)
  )
    throw new Error("검토할 게시글을 확인하지 못했습니다.");
  return { ...result, photoIds: result.photoIds.map(positiveId) };
}

export async function hidePost(postId, { requestId, rule, reason }, token, signal) {
  const key = positiveId(postId);
  const result = await request(`${postPath(key)}/moderation`, token, {
    method: "POST",
    body: { requestId, rule, reason },
    signal,
    json: integerJson,
  });
  return review(result, key);
}

export async function restorePost(postId, actionId, reason, token, signal) {
  const key = positiveId(postId);
  const action = positiveId(actionId);
  const result = await request(`${postPath(key)}/moderation/${action}/restore`, token, {
    method: "POST",
    body: { reason },
    signal,
    json: integerJson,
  });
  const receipt = review(result, key);
  if (receipt.notice.id !== action || !receipt.notice.restoredAt) invalidModeration();
  return receipt;
}
