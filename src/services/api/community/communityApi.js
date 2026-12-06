import { request } from "../api";
import { integerJson } from "../integerJson";

function requestCommunity(path, token, options) {
  return request(path, token, { ...options, json: integerJson });
}

const id = value => encodeURIComponent(value);
export const COMMUNITY_CONTENT_LIMIT = 10000;

function validatePost(title, content) {
  if (typeof title !== "string" || !title.trim() || title.length > 100)
    throw new Error("게시글 제목은 1~100자로 입력해주세요.");
  if (typeof content !== "string" || !content.trim() || content.length > COMMUNITY_CONTENT_LIMIT)
    throw new Error("게시글 내용은 1~10,000자로 입력해주세요.");
}
export function normalizePost(post) {
  if (
    !post ||
    post.id == null ||
    typeof post.title !== "string" ||
    typeof post.content !== "string"
  )
    throw new Error("게시글 응답에 id, title, content가 필요합니다.");
  return {
    id: String(post.id),
    authorId: post.authorId,
    categoryId: post.categoryId,
    title: post.title,
    body: post.content,
    name:
      post.authorNickname ||
      post.author?.nickname ||
      post.nickname ||
      post.authorName ||
      post.author?.name ||
      post.name ||
      (post.authorId == null ? "작성자 미제공" : `사용자 ${post.authorId}`),
    time: post.createdAt ? new Date(post.createdAt).toLocaleDateString("ko-KR") : "",
    category: post.categoryName || post.category?.name || `카테고리 ${post.categoryId}`,
    likesCount: post.likesCount ?? post.likeCount,
    commentsCount: post.commentsCount ?? post.commentCount,
    // The current contract is text-only; render photos only when URLs are explicitly supplied.
    imageUrls: Array.isArray(post.imageUrls)
      ? post.imageUrls.filter(url => typeof url === "string" && /^https?:\/\//i.test(url))
      : [],
  };
}
export async function listPosts(token, signal, { page, size } = {}) {
  const data = await requestCommunity("/community/posts", token, { query: { page, size }, signal });
  if (!Array.isArray(data)) throw new Error("게시글 목록이 배열이 아닙니다.");
  return data.map(normalizePost);
}
export async function getPost(postId, token, signal) {
  return normalizePost(await requestCommunity(`/community/posts/${id(postId)}`, token, { signal }));
}
export function createPost(title, content, token, categoryId) {
  if (!Number.isInteger(categoryId) || categoryId < 0)
    throw new Error("카테고리 ID를 입력해주세요.");
  validatePost(title, content);
  return requestCommunity("/community/posts", token, {
    method: "POST",
    body: { categoryId, title, content },
  });
}
export function updatePost(postId, title, content, token) {
  validatePost(title, content);
  return requestCommunity(`/community/posts/${id(postId)}`, token, {
    method: "PATCH",
    body: { title, content },
  });
}
export function deletePost(postId, token) {
  return requestCommunity(`/community/posts/${id(postId)}`, token, { method: "DELETE" });
}
export function listComments(postId, token, signal) {
  return requestCommunity(`/community/posts/${id(postId)}/comments`, token, { signal });
}
export function createComment(postId, content, token) {
  return requestCommunity(`/community/posts/${id(postId)}/comments`, token, {
    method: "POST",
    body: { content },
  });
}
export function updateComment(postId, commentId, content, token) {
  return requestCommunity(`/community/posts/${id(postId)}/comments/${id(commentId)}`, token, {
    method: "PATCH",
    body: { content },
  });
}
export function deleteComment(postId, commentId, token) {
  return requestCommunity(`/community/posts/${id(postId)}/comments/${id(commentId)}`, token, {
    method: "DELETE",
  });
}
export function listReplies(postId, commentId, token, signal) {
  return requestCommunity(
    `/community/posts/${id(postId)}/comments/${id(commentId)}/replies`,
    token,
    {
      signal,
    }
  );
}
export function createReply(postId, commentId, content, token) {
  return requestCommunity(
    `/community/posts/${id(postId)}/comments/${id(commentId)}/replies`,
    token,
    {
      method: "POST",
      body: { content },
    }
  );
}
export function deleteReply(postId, commentId, replyId, token) {
  return requestCommunity(
    `/community/posts/${id(postId)}/comments/${id(commentId)}/replies/${id(replyId)}`,
    token,
    { method: "DELETE" }
  );
}
export function likePost(postId, token) {
  return requestCommunity(`/community/posts/${id(postId)}/likes`, token, { method: "POST" });
}
export function unlikePost(postId, token) {
  return requestCommunity(`/community/posts/${id(postId)}/likes`, token, { method: "DELETE" });
}
export async function getMyLike(postId, token, signal) {
  const result = await requestCommunity(`/community/posts/${id(postId)}/likes/me`, token, {
    signal,
  });
  if (typeof result?.likedByMe !== "boolean")
    throw new Error("내 좋아요 상태를 확인하지 못했습니다.");
  return result.likedByMe;
}
export async function getLikeCount(postId, token, signal) {
  const result = await requestCommunity(`/community/posts/${id(postId)}/likes/count`, token, {
    signal,
  });
  if (!Number.isSafeInteger(result?.count) || result.count < 0)
    throw new Error("좋아요 수를 확인하지 못했습니다.");
  return { count: result.count };
}
