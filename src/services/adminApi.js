import { request } from "./api";
export function createUser({ email, password, name, nickname, grade }, token) {
    return request("/auth/admin/users", token, {
        method: "POST",
        body: { email, password, name, nickname, grade },
    });
}
export function getUser(email, token, signal) {
    return request(`/auth/admin/users/${encodeURIComponent(email)}`, token, { signal });
}
export function updateUser(email, { name, nickname, grade }, token) {
    return request(`/auth/admin/users/${encodeURIComponent(email)}`, token, {
        method: "PATCH",
        body: { name, nickname, grade },
    });
}
export function deleteUser(email, token) {
    return request(`/auth/admin/users/${encodeURIComponent(email)}`, token, { method: "DELETE" });
}
