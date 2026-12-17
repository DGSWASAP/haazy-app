import { chatRequestFailed, chatTicket, forgetRoom } from "../offlineChat";
import { Platform } from "react-native";
import { sendWithPhotoSharing } from "./photoRequests";
import {
  clearSessionIfCurrent,
  forgetPendingSessionLogout,
  getPendingSessionLogouts,
  getSession,
  replaceSession,
} from "../session";
import { ApiError, sendRequest } from "./http";
import { clearBoardPages, readBoardPage } from "./boardPages";

export { ApiError, apiUrl } from "./http";

let refreshFlight;
let logoutRetry;
const endingSessions = new Map();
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

export async function getValidAccessToken(expectedToken) {
  let snapshot = await getSession(expectedToken);
  if (!snapshot) throw new ApiError("로그인이 필요합니다. 다시 로그인해주세요.", 401);
  if (canRefresh(snapshot) && snapshot.expiresAt && Date.now() >= snapshot.expiresAt)
    snapshot = await refreshSession(snapshot);
  await assertCurrent(snapshot);
  return snapshot.accessToken;
}

async function sendForSession(path, snapshot, options) {
  const write = Boolean(options.method && options.method !== "GET");
  if (write) clearBoardPages(snapshot.identityRevision);
  let result;
  try {
    const send = signal =>
      sendRequest(path, snapshot.accessToken, signal ? { ...options, signal } : options);
    result = options.boardPage ? await readBoardPage(path, snapshot, options, send) : await send();
    await assertCurrent(snapshot);
    if (options.method === "DELETE") {
      const left = path.match(/^\/api\/chat\/rooms\/(\d+)\/participants\/me$/);
      if (left) void forgetRoom(chatTicket(), left[1]);
    }
  } catch (error) {
    if (
      (path.startsWith("/api/chat/") && error.status !== 401) ||
      (path === "/api/users/me" && error.status === 403)
    )
      chatRequestFailed(snapshot.identityRevision, error);
    if ([401, 403, 404].includes(error.status) || error.code === "SESSION_CHANGED")
      clearBoardPages(snapshot.identityRevision);
    if (options.responseType === "blob") result?.close?.();
    throw error;
  } finally {
    if (write) clearBoardPages(snapshot.identityRevision);
  }
  return result;
}

export async function request(path, token, options = {}) {
  if (options.authenticated === false) return sendRequest(path, null, options);
  let snapshot = await getSession(token);
  if (!snapshot) throw new ApiError("로그인이 필요합니다. 다시 로그인해주세요.", 401);
  let refreshed = false;
  if (canRefresh(snapshot) && snapshot.expiresAt && Date.now() >= snapshot.expiresAt) {
    snapshot = await refreshSession(snapshot).catch(error => {
      if (path.startsWith("/api/chat/")) chatRequestFailed(snapshot.identityRevision, error);
      throw error;
    });
    refreshed = true;
  }
  await assertCurrent(snapshot);
  try {
    return await sendWithPhotoSharing(path, snapshot, options, sendForSession, sessionChanged);
  } catch (error) {
    if (!isSessionUnauthorized(error)) throw error;
    if (!refreshed && canRefresh(snapshot)) {
      const next = await refreshSession(snapshot).catch(refreshError => {
        chatRequestFailed(snapshot.identityRevision, error);
        throw Object.assign(refreshError, { accessDenied: true });
      });
      await assertCurrent(next);
      try {
        return await sendWithPhotoSharing(path, next, options, sendForSession, sessionChanged);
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

async function endSession(initial) {
  let snapshot = initial;
  if (refreshFlight?.revision === initial.revision) {
    snapshot = await refreshFlight.promise.catch(() => initial);
  }
  if (!snapshot.refreshToken) {
    // 복원한 세션의 토큰만 사용한다. 늦은 401이 다음 계정을 갱신하거나 종료하면 안 된다.
    const confirmation = sendRequest("/auth/user/logout/current", snapshot.accessToken, {
      method: "POST",
      redirect: "error",
    }).then(
      () => true,
      () => false
    );
    const localCleared = await clearSessionIfCurrent(snapshot.revision);
    return { localCleared, remoteConfirmed: await confirmation };
  }
  // 모바일은 실패한 리프레시 토큰을 다음 시도까지 보관하므로 원격 결과를 먼저 확인한다.
  const remoteConfirmed = await revokeSession(snapshot.refreshToken).then(
    () => true,
    () => false
  );
  const localCleared = await clearSessionIfCurrent(snapshot.revision, {
    retryLogout: !remoteConfirmed,
  });
  return { remoteConfirmed, localCleared };
}

export async function logoutCurrentSession(expectedIdentityRevision) {
  const initial = await getSession();
  if (
    expectedIdentityRevision !== undefined &&
    initial?.identityRevision !== expectedIdentityRevision
  )
    return { remoteConfirmed: false, localCleared: false };
  if (!initial) return { remoteConfirmed: false, localCleared: true };
  const pending = endingSessions.get(initial.identityRevision);
  if (pending) return pending;
  const ending = endSession(initial);
  endingSessions.set(initial.identityRevision, ending);
  try {
    return await ending;
  } finally {
    endingSessions.delete(initial.identityRevision);
  }
}
