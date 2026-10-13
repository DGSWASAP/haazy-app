import { BASE_URL } from "../constants/api";
import { getAccessToken, clearSession } from "./session";
export class ApiError extends Error {
    constructor(message, status, data) {
        super(message);
        this.name = "ApiError";
        this.status = status;
        this.data = data;
    }
}
export function apiUrl(path, query = {}) {
    const params = Object.entries(query)
        .filter(([, value]) => value !== undefined && value !== null && value !== "")
        .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`)
        .join("&");
    return `${BASE_URL}${path}${params ? `?${params}` : ""}`;
}
export async function request(
    path,
    token,
    { method = "GET", body, signal, authenticated = true, query, responseType = "json" } = {}
) {
    const accessToken = authenticated
        ? token === undefined
            ? await getAccessToken()
            : token
        : null;
    if (authenticated && !accessToken)
        throw new ApiError("로그인이 필요합니다. 다시 로그인해주세요.", 401);
    const response = await fetch(apiUrl(path, query), {
        method,
        signal,
        headers: {
            ...(authenticated ? { Authorization: `Bearer ${accessToken}` } : {}),
            ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
        },
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
    const text = await response.text();
    let payload = null;
    if (text) {
        try {
            payload = JSON.parse(text);
        } catch {
            if (response.ok && responseType !== "text")
                throw new ApiError(
                    `서버 응답이 JSON 형식이 아닙니다. (HTTP ${response.status})`,
                    response.status
                );
            payload = text;
        }
    }
    if (!response.ok) {
        if (response.status === 401 && authenticated && token === undefined) await clearSession();
        const fallback = {
            400: "입력값을 확인해주세요.",
            401: "이메일과 비밀번호를 확인하거나 다시 로그인해주세요.",
            403: "이 작업을 수행할 권한이 없습니다.",
            404: "요청한 데이터를 찾을 수 없습니다.",
            409: "이미 처리되었거나 중복된 요청입니다.",
            429: "요청이 너무 많습니다. 잠시 후 다시 시도해주세요.",
            503: "서비스를 일시적으로 사용할 수 없습니다.",
        };
        throw new ApiError(
            payload?.message ||
                fallback[response.status] ||
                `요청에 실패했습니다. (HTTP ${response.status})`,
            response.status,
            payload
        );
    }
    if (responseType === "text") return text;
    return payload && typeof payload === "object" && Object.hasOwn(payload, "data")
        ? payload.data
        : payload;
}
export const api = {
    get: (path, options) => request(path, undefined, options),
    post: (path, body, options) => request(path, undefined, { ...options, method: "POST", body }),
    patch: (path, body, options) => request(path, undefined, { ...options, method: "PATCH", body }),
    delete: (path, options) => request(path, undefined, { ...options, method: "DELETE" }),
};
