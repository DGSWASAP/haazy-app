import { request } from "./api";
const id = value => encodeURIComponent(value);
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
        name: post.authorId == null ? "작성자 미제공" : `사용자 ${post.authorId}`,
        time: post.createdAt ? new Date(post.createdAt).toLocaleDateString("ko-KR") : "",
        category: `카테고리 ${post.categoryId}`,
    };
}
export async function listPosts(token, signal) {
    const data = await request("/community/posts", token, { signal });
    if (!Array.isArray(data)) throw new Error("게시글 목록이 배열이 아닙니다.");
    return data.map(normalizePost);
}
export async function getPost(postId, token, signal) {
    return normalizePost(await request(`/community/posts/${id(postId)}`, token, { signal }));
}
export function createPost(title, content, token, categoryId) {
    if (!Number.isInteger(categoryId) || categoryId < 0)
        throw new Error("카테고리 ID를 입력해주세요.");
    return request("/community/posts", token, {
        method: "POST",
        body: { categoryId, title, content },
    });
}
export function updatePost(postId, title, content, token) {
    return request(`/community/posts/${id(postId)}`, token, {
        method: "PATCH",
        body: { title, content },
    });
}
export function deletePost(postId, token) {
    return request(`/community/posts/${id(postId)}`, token, { method: "DELETE" });
}
export function listComments(postId, token, signal) {
    return request(`/community/posts/${id(postId)}/comments`, token, { signal });
}
export function createComment(postId, content, token) {
    return request(`/community/posts/${id(postId)}/comments`, token, {
        method: "POST",
        body: { content },
    });
}
export function updateComment(postId, commentId, content, token) {
    return request(`/community/posts/${id(postId)}/comments/${id(commentId)}`, token, {
        method: "PATCH",
        body: { content },
    });
}
export function deleteComment(postId, commentId, token) {
    return request(`/community/posts/${id(postId)}/comments/${id(commentId)}`, token, {
        method: "DELETE",
    });
}
export function listReplies(postId, commentId, token, signal) {
    return request(`/community/posts/${id(postId)}/comments/${id(commentId)}/replies`, token, {
        signal,
    });
}
export function createReply(postId, commentId, content, token) {
    return request(`/community/posts/${id(postId)}/comments/${id(commentId)}/replies`, token, {
        method: "POST",
        body: { content },
    });
}
export function deleteReply(postId, commentId, replyId, token) {
    return request(
        `/community/posts/${id(postId)}/comments/${id(commentId)}/replies/${id(replyId)}`,
        token,
        { method: "DELETE" }
    );
}
export function likePost(postId, token) {
    return request(`/community/posts/${id(postId)}/likes`, token, { method: "POST" });
}
export function unlikePost(postId, token) {
    return request(`/community/posts/${id(postId)}/likes`, token, { method: "DELETE" });
}
export function getLikeCount(postId, token, signal) {
    return request(`/community/posts/${id(postId)}/likes/count`, token, { signal });
}
