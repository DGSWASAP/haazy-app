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
