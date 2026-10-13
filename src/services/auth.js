import { request } from "./api";

export function normalizeAccessToken(value) {
    let token = value.trim();
    // Swagger 응답 전체 또는 JSON 문자열을 붙여넣은 경우에도 토큰만 사용합니다.
    try {
        const parsed = JSON.parse(token);
        token =
            typeof parsed === "string" ? parsed : parsed?.accessToken || parsed?.data?.accessToken;
    } catch {
        // 일반 토큰 문자열은 그대로 처리합니다.
    }
    if (typeof token !== "string") throw new Error("응답에서 accessToken을 찾을 수 없습니다.");
    token = token
        .trim()
        .replace(/^Bearer\s+/i, "")
        .trim();
    if (!token || /\s|["{}]/.test(token)) {
        throw new Error("accessToken 값만 입력하거나 로그인 응답 전체를 붙여넣어주세요.");
    }
    return token;
}

export async function login(email, password) {
    const result = await request("/auth/user/login", null, {
        method: "POST",
        body: { email: email.trim(), password },
        authenticated: false,
    });
    if (typeof result?.accessToken !== "string") {
        throw new Error("로그인 응답에 accessToken이 없습니다.");
    }
    return normalizeAccessToken(result.accessToken);
}
