import { request } from "../api";
import { positiveId } from "../id";
import { integerJson } from "../integerJson";
import { matchesPage } from "../pagination";

const admin = "/api/admin/community";
const member = "/api/users/me/community-moderation";
const size = 20;
const postPath = postId => `${admin}/posts/${positiveId(postId)}`;

function notice(value) {
  return { ...value, id: positiveId(value?.id), postId: positiveId(value?.postId) };
}

function review(value) {
  return { ...value, notice: notice(value?.notice) };
}

async function history(path, convert, { page, postId }, token, signal) {
  const query = { page, size, postId: postId == null ? undefined : positiveId(postId) };
  const result = await request(path, token, { query, signal, json: integerJson });
  if (!matchesPage(result, page, size)) throw new Error("게시글 조치 내역을 확인하지 못했습니다.");
  return { ...result, content: result.content.map(convert) };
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

export function hidePost(postId, { requestId, rule, reason }, token, signal) {
  return request(`${postPath(postId)}/moderation`, token, {
    method: "POST",
    body: { requestId, rule, reason },
    signal,
    json: integerJson,
  });
}

export function restorePost(postId, actionId, reason, token, signal) {
  return request(`${postPath(postId)}/moderation/${positiveId(actionId)}/restore`, token, {
    method: "POST",
    body: { reason },
    signal,
    json: integerJson,
  });
}
