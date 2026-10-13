import { BASE_URL } from "../constants/api";

import axios from "axios";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import { STORAGE_KEYS } from "../constants/storageKeys";

export async function request(
    path,
    token,
    { method = "GET", body, signal, authenticated = true } = {}
) {
    if (body && authenticated) body = { ...body, categoryId: body.categoryId ?? 5 };
    if (authenticated && !token) throw new Error("accessToken을 먼저 설정해주세요.");
    const response = await fetch(`${BASE_URL}${path}`, {
        method,
        signal,
        headers: {
            ...(authenticated ? { Authorization: `Bearer ${token}` } : {}),
            ...(body ? { "Content-Type": "application/json" } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const text = await response.text();
    let payload;
    try {
        payload = text ? JSON.parse(text) : null;
    } catch {
        throw new Error(`서버 응답이 JSON 형식이 아닙니다. (HTTP ${response.status})`);
    }
    if (!response.ok) {
        if (response.status === 401)
            throw new Error(
                authenticated
                    ? "서버가 인증을 거부했습니다. (HTTP 401) 서버 인증 설정에서 다시 로그인해주세요."
                    : "로그인에 실패했습니다. 이메일과 비밀번호를 확인해주세요. (HTTP 401)"
            );
        if (response.status === 403) throw new Error("이 작업을 수행할 권한이 없습니다.");
        throw new Error(`HTTP ${response.status}: ${payload?.message || "요청에 실패했습니다."}`);
    }
    return payload && Object.hasOwn(payload, "data") ? payload.data : payload;
}

/**
 * 중앙화된 axios 인스턴스
 * - baseURL: 환경변수에서 설정
 * - timeout: 10초
 * - 자동 인증 헤더 주입
 * - 에러 처리 통일
 */
export const api = axios.create({
    baseURL: BASE_URL,
    timeout: 10000,
    headers: {
        "Content-Type": "application/json",
    },
});

/**
 * 요청 인터셉터: 저장된 토큰을 Authorization 헤더에 자동 주입
 */
api.interceptors.request.use(async config => {
    try {
        const token =
            Platform.OS === "web"
                ? globalThis.localStorage?.getItem(STORAGE_KEYS.ACCESS_TOKEN)
                : await SecureStore.getItemAsync(STORAGE_KEYS.ACCESS_TOKEN);
        if (token) {
            config.headers.Authorization = `Bearer ${token}`;
        }
    } catch (error) {
        console.log("Failed to retrieve token:", error);
    }
    return config;
});

/**
 * 응답 인터셉터: 에러 처리 통일
 */
api.interceptors.response.use(
    response => response.data,
    error => {
        if (error.response) {
            // 서버가 응답한 에러 (4xx, 5xx)
            return Promise.reject({
                status: error.response.status,
                message: error.response.data?.message || error.response.statusText,
                data: error.response.data,
            });
        } else if (error.request) {
            // 요청은 했으나 응답이 없는 경우
            return Promise.reject({
                status: 0,
                message: "서버 응답이 없습니다. 네트워크를 확인해주세요.",
            });
        } else {
            // 요청 설정 중 에러
            return Promise.reject({
                status: 0,
                message: error.message || "요청 중 오류가 발생했습니다.",
            });
        }
    }
);
