import { API_ENDPOINTS } from "../../../constants/api";
import { saveSession } from "../../session";
import { request } from "../api";
export { logoutCurrentSession } from "../api";

const publicRequest = (path, options) => request(path, null, { ...options, authenticated: false });

export function normalizeAccessToken(value) {
  let token = (value || "").trim();
  try {
    const parsed = JSON.parse(token);
    token = typeof parsed === "string" ? parsed : parsed?.accessToken || parsed?.data?.accessToken;
  } catch {
    /* Raw token */
  }
  if (typeof token !== "string") throw new Error("응답에서 accessToken을 찾을 수 없습니다.");
  token = token
    .trim()
    .replace(/^Bearer\s+/i, "")
    .trim();
  if (!token || /\s|["{}]/.test(token)) throw new Error("유효한 accessToken을 입력해주세요.");
  return token;
}

async function authenticate(path, body) {
  const response = await publicRequest(path, { method: "POST", body });
  const accessToken = normalizeAccessToken(response?.accessToken || "");
  await saveSession({ ...response, accessToken });
  return accessToken;
}

export function login(email, password) {
  return authenticate(API_ENDPOINTS.LOGIN.BASE, { email: email.trim(), password });
}

export function signup({ email, emailVerificationToken, password, name, nickname }) {
  return publicRequest(API_ENDPOINTS.SIGNUP, {
    method: "POST",
    body: {
      email: email.trim(),
      emailVerificationToken,
      password,
      name: name.trim(),
      nickname: nickname.trim(),
    },
  });
}

export function sendEmailVerification(email) {
  return publicRequest(API_ENDPOINTS.VERIFY.EMAIL_SEND, {
    method: "POST",
    body: { email: email.trim() },
  });
}

export function confirmEmailVerification(email, code) {
  return publicRequest(API_ENDPOINTS.VERIFY.EMAIL_CONFIRM, {
    method: "POST",
    body: { email: email.trim(), code },
  });
}

export function googleLogin(googleIdToken) {
  return authenticate(API_ENDPOINTS.LOGIN.GOOGLE, { googleIdToken });
}

export function getGoogleConfig(signal) {
  return publicRequest("/auth/user/google-config", { signal });
}
