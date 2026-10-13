import { request, apiUrl } from "./api";
import { saveSession } from "./session";
const publicRequest = (path, options) => request(path, null, { ...options, authenticated: false });
export function normalizeAccessToken(value) {
    let token = value.trim();
    try {
        const parsed = JSON.parse(token);
        token =
            typeof parsed === "string" ? parsed : parsed?.accessToken || parsed?.data?.accessToken;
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
    return authenticate("/auth/user/login", { email: email.trim(), password });
}
export function signup({ email, emailVerificationToken, password, name, nickname }) {
    return publicRequest("/auth/user/signup", {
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
export function checkEmail(email, signal) {
    return publicRequest("/auth/user/check-email", { query: { email: email.trim() }, signal });
}
export function sendEmailVerification(email) {
    return publicRequest("/auth/user/email-verification/send", {
        method: "POST",
        body: { email: email.trim() },
    });
}
export function confirmEmailVerification(email, code) {
    return publicRequest("/auth/user/email-verification/confirm", {
        method: "POST",
        body: { email: email.trim(), code },
    });
}
export function googleLogin(googleIdToken) {
    return authenticate("/auth/user/google-login", { googleIdToken });
}
export function naverLogin(naverAccessToken) {
    return authenticate("/auth/user/naver-login", { naverAccessToken });
}
export function getGoogleConfig(signal) {
    return publicRequest("/auth/user/google-config", { signal });
}
export function getNaverConfig(signal) {
    return publicRequest("/auth/user/naver/config", { signal });
}
// These endpoints are browser navigation endpoints (302 and HTML), not JSON APIs.
// Navigate to start to preserve the OAuth cookie; the provider calls callback with code/state.
export function getNaverStartUrl() {
    return apiUrl("/auth/user/naver/start");
}
export function getNaverCallbackUrl({ code, state, error } = {}) {
    return apiUrl("/auth/user/naver/callback", { code, state, error });
}
