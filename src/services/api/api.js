import { create } from "axios";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import { STORAGE_KEYS } from "../../constants/storageKeys";

import { BASE_URL } from "../../constants/api";
import { clearSession, getAccessToken } from "../session";
export class ApiError extends Error {
  constructor(message, status, data) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.data = data;
  }
}
export function apiUrl(path, query = {}) {
  if (!BASE_URL) {
    throw new ApiError(
      "API 서버 주소(EXPO_PUBLIC_API_BASE_URL)가 설정되지 않았습니다. .env 파일을 확인해주세요.",
      0
    );
  }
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
  const accessToken = authenticated ? await getAccessToken() : null;
  if (authenticated && (!accessToken || (token !== undefined && token !== accessToken)))
    throw new ApiError("로그인이 필요합니다. 다시 로그인해주세요.", 401);
  const url = apiUrl(path, query);
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (signal?.aborted) abort();
  else signal?.addEventListener("abort", abort, { once: true });
  let timedOut = false;
  const timeout = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, 10000);
  try {
    const response = await fetch(url, {
      method,
      signal: controller.signal,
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
      if (response.status === 401 && authenticated) await clearSession(accessToken);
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
  } catch (error) {
    if (timedOut && !signal?.aborted)
      throw new ApiError("요청 시간이 초과되었습니다. 다시 시도해주세요.", 0);
    throw error;
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener("abort", abort);
  }
}

/**
 * 중앙화된 axios 인스턴스
 * - baseURL: 환경변수에서 설정
 * - timeout: 10초
 * - 자동 인증 헤더 주입
 * - 에러 처리 통일
 */
export const api = create({
  baseURL: BASE_URL || undefined,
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
