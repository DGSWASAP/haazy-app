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
const endingSessions = new Set();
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
  } catch (error) {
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
    snapshot = await refreshSession(snapshot);
    refreshed = true;
  }
  await assertCurrent(snapshot);
  try {
    return await sendWithPhotoSharing(path, snapshot, options, sendForSession, sessionChanged);
  } catch (error) {
    if (!isSessionUnauthorized(error)) throw error;
    if (!refreshed && canRefresh(snapshot)) {
      const next = await refreshSession(snapshot);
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
