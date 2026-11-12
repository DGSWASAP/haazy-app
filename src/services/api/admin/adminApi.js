import { request } from "../api";
export async function createUser({ email, password, name, nickname, grade }, token) {
  return validateUser(
    await request("/auth/admin/users", token, {
      method: "POST",
      body: { email, password, name, nickname, grade },
    }),
    email
  );
}
export async function getUser(email, token, signal) {
  return validateUser(
    await request(`/auth/admin/users/${encodeURIComponent(email)}`, token, { signal }),
    email
  );
}
export async function updateUser(email, { name, nickname, grade }, token) {
  return validateUser(
    await request(`/auth/admin/users/${encodeURIComponent(email)}`, token, {
      method: "PATCH",
      body: { name, nickname, grade },
    }),
    email
  );
}
export function deleteUser(email, token) {
  return request(`/auth/admin/users/${encodeURIComponent(email)}`, token, { method: "DELETE" });
}

function validateUser(user, email) {
  if (
    !Number.isSafeInteger(user?.id) ||
    user.id <= 0 ||
    typeof user.email !== "string" ||
    user.email.toLowerCase() !== email.toLowerCase() ||
    typeof user.name !== "string" ||
    typeof user.nickname !== "string" ||
    !["BRONZE", "SILVER", "GOLD", "VIP", "ADMIN"].includes(user.grade)
  )
    throw Object.assign(new Error("서버 응답을 확인할 수 없습니다. 이메일로 다시 조회해주세요."), {
      code: "INVALID_ADMIN_USER_RESPONSE",
    });
  return user;
}
