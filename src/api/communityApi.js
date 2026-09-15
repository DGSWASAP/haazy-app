import { request } from './client';


function normalizePost(post) {
    if (
        !post ||
        post.id == null ||
        typeof post.title !== 'string' ||
        typeof post.content !== 'string'
    ) {
        throw new Error(
            '게시글 응답 구조가 예상과 다릅니다. id, title, content 필드가 필요합니다. 백엔드 응답 명세를 확인해주세요.',
        );
    }
    return {
        id: String(post.id),
        title: post.title,
        body: post.content,
        name:
            post.authorName ||
            post.name ||
            post.author?.name ||
            '작성자 미제공',
        time: post.createdAt
            ? new Date(post.createdAt).toLocaleDateString('ko-KR')
            : '',
        category: '자유게시판',
    };
}



export async function listPosts(token, signal) {
    const data = await request('/community/posts', token, { signal });
    if (!Array.isArray(data))
        throw new Error(
            '게시글 목록 응답이 배열이 아닙니다. 백엔드 응답 명세를 확인해주세요.',
        );
    return data.map(normalizePost);
}

export async function getPost(id, token, signal) {
    return normalizePost(
        await request(`/community/posts/${encodeURIComponent(id)}`, token, {
            signal,
        }),
    );
}

export function createPost(title, content, token) {
    return request('/community/posts', token, {
        method: 'POST',
        body: { title, content },
    });
}

export function updatePost(id, title, content, token) {
    return request(`/community/posts/${encodeURIComponent(id)}`, token, {
        method: 'PATCH',
        body: { title, content },
    });
}

export function deletePost(id, token) {
    return request(`/community/posts/${encodeURIComponent(id)}`, token, {
        method: 'DELETE',
    });
}
