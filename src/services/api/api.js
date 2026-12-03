import { BASE_URL } from "../../constants/api";
import { Platform } from "react-native";
import {
  clearSessionIfCurrent,
  forgetPendingSessionLogout,
  getPendingSessionLogouts,
  getSession,
  replaceSession,
} from "../session";
let refreshFlight;
let logoutRetry;
const endingSessions = new Set();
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
      "API 서버 주소(EXPO_PUBLIC_API_BASE_URL)에 올바른 HTTP 또는 HTTPS 주소를 설정해주세요.",
      0
    );
  }
  const params = Object.entries(query)
    .filter(([, value]) => value !== undefined && value !== null && value !== "")
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`)
    .join("&");
  return `${BASE_URL}${path}${params ? `?${params}` : ""}`;
}
function sessionChanged() {
  return Object.assign(new ApiError("로그인 세션이 변경되었습니다. 다시 시도해주세요.", 401), {
    code: "SESSION_CHANGED",
  });
}
function isSessionUnauthorized(error) {
  return (
    error.status === 401 &&
    error.code !== "SESSION_CHANGED" &&
    !["INVALID_CREDENTIALS", "INVALID_GOOGLE_TOKEN", "PUSH_LOGIN_REQUIRED"].includes(
      error.data?.code
    )
  );
}
async function assertCurrent(snapshot) {
  const current = await getSession();
  if (
    !current ||
    current.identityRevision !== snapshot.identityRevision ||
    endingSessions.has(snapshot.identityRevision)
  )
    throw sessionChanged();
  return current;
}
const canRefresh = snapshot => Platform.OS !== "web" && Boolean(snapshot?.refreshToken);

function refreshSession(snapshot) {
  if (refreshFlight?.revision === snapshot.revision) return refreshFlight.promise;
  const flight = { revision: snapshot.revision };
  flight.promise = (async () => {
    const current = await assertCurrent(snapshot);
    if (current.revision !== snapshot.revision) return current;
    try {
      const tokens = await request("/auth/user/refresh", null, {
        authenticated: false,
        method: "POST",
        body: { refreshToken: snapshot.refreshToken },
      });
      if (!tokens?.refreshToken || !Number.isFinite(tokens.expiresIn) || tokens.expiresIn <= 0)
        throw new ApiError("토큰 갱신 응답이 올바르지 않습니다. 다시 로그인해주세요.", 0);
      if (!(await replaceSession(snapshot.revision, tokens))) throw sessionChanged();
      const next = await getSession();
      if (next?.revision !== snapshot.revision + 1 || next.accessToken !== tokens.accessToken)
        throw sessionChanged();
      return next;
    } catch (error) {
      if (error.status === 401 && error.code !== "SESSION_CHANGED")
        await clearSessionIfCurrent(snapshot.revision);
      throw error;
    }
  })().catch(error => {
    if (refreshFlight === flight) refreshFlight = undefined;
    throw error;
  });
  refreshFlight = flight;
  return flight.promise;
}

export async function getValidAccessToken() {
  let snapshot = await getSession();
  if (!snapshot) throw new ApiError("로그인이 필요합니다. 다시 로그인해주세요.", 401);
  if (canRefresh(snapshot) && snapshot.expiresAt && Date.now() >= snapshot.expiresAt)
    snapshot = await refreshSession(snapshot);
  await assertCurrent(snapshot);
  return snapshot.accessToken;
}

async function sendForSession(path, snapshot, options) {
  const result = await sendRequest(path, snapshot.accessToken, options);
  try {
    await assertCurrent(snapshot);
  } catch (error) {
    if (options.responseType === "blob") result?.close?.();
    throw error;
  }
  return result;
}

export async function request(path, token, options = {}) {
  if (options.authenticated === false) return sendRequest(path, null, options);
  let snapshot = await getSession(token);
  if (!snapshot) throw new ApiError("로그인이 필요합니다. 다시 로그인해주세요.", 401);
  let refreshed = false;
  if (canRefresh(snapshot) && snapshot.expiresAt && Date.now() >= snapshot.expiresAt) {
    snapshot = await refreshSession(snapshot);
    refreshed = true;
  }
  await assertCurrent(snapshot);
  try {
    return await sendForSession(path, snapshot, options);
  } catch (error) {
    if (!isSessionUnauthorized(error)) throw error;
    if (!refreshed && canRefresh(snapshot)) {
      const next = await refreshSession(snapshot);
      await assertCurrent(next);
      try {
        return await sendForSession(path, next, options);
      } catch (retryError) {
        if (isSessionUnauthorized(retryError)) await clearSessionIfCurrent(next.revision);
        throw retryError;
      }
    }
    if (error.code !== "SESSION_CHANGED") await clearSessionIfCurrent(snapshot.revision);
    throw error;
  }
}

function revokeSession(refreshToken) {
  return request("/auth/user/logout", null, {
    authenticated: false,
    method: "POST",
    body: { refreshToken },
  });
}

export async function retryPreviousSessionLogouts() {
  if (Platform.OS === "web") return;
  logoutRetry ??= (async () => {
    const attempted = new Set();
    let token;
    while ((token = (await getPendingSessionLogouts()).find(entry => !attempted.has(entry)))) {
      attempted.add(token);
      try {
        await revokeSession(token);
        await forgetPendingSessionLogout(token);
      } catch {
        // Leave failed revocations in secure storage for the next retry.
      }
    }
  })()
    .catch(() => {})
    .finally(() => {
      logoutRetry = undefined;
    });
  return logoutRetry;
}

export async function logoutCurrentSession() {
  const initial = await getSession();
  if (!initial) return { remoteConfirmed: false, localCleared: true };
  endingSessions.add(initial.identityRevision);
  let snapshot = initial;
  let remoteConfirmed = false;
  try {
    if (refreshFlight?.revision === initial.revision) {
      try {
        snapshot = await refreshFlight.promise;
      } catch {
        /* 원래 토큰으로 원격 종료 시도 */
      }
    }
    if (snapshot.refreshToken) {
      await revokeSession(snapshot.refreshToken);
      remoteConfirmed = true;
    }
  } catch {
    // 원격 종료 실패와 관계없이 해당 로컬 세션만 정리한다.
  }
  try {
    const localCleared = await clearSessionIfCurrent(snapshot.revision, {
      retryLogout: !remoteConfirmed,
    });
    return { remoteConfirmed, localCleared };
  } finally {
    endingSessions.delete(initial.identityRevision);
  }
}

async function sendRequest(
  path,
  token,
  {
    method = "GET",
    body,
    signal,
    authenticated = true,
    query,
    timeoutMs = 10000,
    responseType = "json",
    json = JSON,
  } = {}
) {
  const isFormData = typeof FormData !== "undefined" && body instanceof FormData;
  const url = apiUrl(path, query);
  const requestBody = body === undefined || isFormData ? body : json.stringify(body);
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (signal?.aborted) abort();
  else signal?.addEventListener("abort", abort, { once: true });
  let timedOut = false;
  const timeout = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  try {
    const response = await fetch(url, {
      method,
      ...(responseType === "blob" ? { redirect: "error" } : {}),
      signal: controller.signal,
      headers: {
        ...(authenticated ? { Authorization: `Bearer ${token}` } : {}),
        ...(body !== undefined && !isFormData ? { "Content-Type": "application/json" } : {}),
      },
      ...(body !== undefined ? { body: requestBody } : {}),
    });
    if (response.ok && responseType === "blob") return await response.blob();
    const text = await response.text();
    let payload = null;
    if (text) {
      try {
        payload = json.parse(text);
      } catch {
        if (response.ok)
          throw new ApiError(
            `서버 응답이 JSON 형식이 아닙니다. (HTTP ${response.status})`,
            response.status
          );
        payload = text;
      }
    }
    if (!response.ok) {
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
    return payload && typeof payload === "object" && Object.hasOwn(payload, "data")
      ? payload.data
      : payload;
  } catch (error) {
    if (timedOut && !signal?.aborted)
      throw Object.assign(new ApiError("요청 시간이 초과되었습니다. 다시 시도해주세요.", 0), {
        code: "REQUEST_TIMEOUT",
      });
    // Expo's native fetch prefixes transport errors, while the RN and web polyfills use TypeError.
    const transportFailed = error?.name === "TypeError" || /^fetch failed:/.test(error?.message);
    if (!controller.signal.aborted && transportFailed)
      throw Object.assign(new ApiError("서버에 연결할 수 없습니다. 네트워크를 확인해주세요.", 0), {
        code: "NETWORK_ERROR",
      });
    throw error;
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener("abort", abort);
  }
}
