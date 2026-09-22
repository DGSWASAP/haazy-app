import axios from "axios";
import * as SecureStore from "expo-secure-store";
import { STORAGE_KEYS } from "../constants/storageKeys";

/**
 * 중앙화된 axios 인스턴스
 * - baseURL: 환경변수에서 설정
 * - timeout: 10초
 * - 자동 인증 헤더 주입
 * - 에러 처리 통일
 */
export const api = axios.create({
    baseURL: process.env.EXPO_PUBLIC_API_BASE_URL,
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
        const token = await SecureStore.getItemAsync(STORAGE_KEYS.ACCESS_TOKEN);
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
