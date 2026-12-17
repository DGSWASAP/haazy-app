import { eraseVault } from "./chatVault";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import { STORAGE_KEYS } from "../constants/storageKeys";
const EXPIRY_KEY = "haazyTokenExpiresAt";
const REFRESH_TOKEN = /^[A-Za-z0-9_-]{43}$/;
const listeners = new Set();
let storageTask = Promise.resolve();
let mobileRead;
let expiryTimer;
let revision = 0;
let identityRevision = 0;
const previousAccessTokens = new Set();
let webRefreshToken = null;
let webAccessToken = null;
let observedWebAccess;

function scheduleExpiry(expiry) {
  clearTimeout(expiryTimer);
  if (!expiry) return;
  expiryTimer = setTimeout(
    () => {
      getAccessToken().catch(() => notify(null));
    },
    Math.min(Math.max(0, expiry - Date.now()), 2147483647)
  );
  expiryTimer?.unref?.();
}
export function withSessionStorage(task) {
  // A queued write must separate callers even while the previous read is in flight.
  mobileRead = undefined;
  const result = storageTask.then(task, task);
  storageTask = result.catch(() => {});
  return result;
}
function notify(token, reason) {
  for (const listener of listeners) listener(token, { revision, identityRevision, reason });
}
function handleWebSessionChange({ key, storageArea }) {
  if (
    storageArea === globalThis.localStorage &&
    [STORAGE_KEYS.ACCESS_TOKEN, EXPIRY_KEY, null].includes(key)
  )
    getSession().catch(() => {});
}
export function subscribeSession(listener) {
  if (Platform.OS === "web" && !listeners.size)
    globalThis.addEventListener?.("storage", handleWebSessionChange);
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (Platform.OS === "web" && !listeners.size)
      globalThis.removeEventListener?.("storage", handleWebSessionChange);
  };
}
async function read(key) {
  return Platform.OS === "web"
    ? globalThis.localStorage?.getItem(key)
    : SecureStore.getItemAsync(key);
}
async function write(key, value) {
  if (Platform.OS === "web") globalThis.localStorage.setItem(key, value);
  else await SecureStore.setItemAsync(key, value);
}
async function remove(key) {
  if (Platform.OS === "web") globalThis.localStorage?.removeItem(key);
  else await SecureStore.deleteItemAsync(key);
}
function parseMobileRecord(raw) {
  if (!raw) return null;
  try {
    const record = JSON.parse(raw);
    return record?.version === 1 ? record : null;
  } catch {
    return null;
  }
}
async function readMobileRecord() {
  return parseMobileRecord(await read(STORAGE_KEYS.SESSION));
}
function pendingLogouts(record) {
  return Array.isArray(record?.pendingLogouts)
    ? record.pendingLogouts.filter(token => typeof token === "string" && REFRESH_TOKEN.test(token))
    : [];
}
async function removeSession(logouts = []) {
  clearTimeout(expiryTimer);
  await Promise.all([remove(STORAGE_KEYS.ACCESS_TOKEN), remove(EXPIRY_KEY)]);
  if (Platform.OS !== "web") {
    await eraseVault().catch(() => {});
    if (logouts.length)
      await write(
        STORAGE_KEYS.SESSION,
        JSON.stringify({ version: 1, accessToken: null, pendingLogouts: logouts })
      );
    else await remove(STORAGE_KEYS.SESSION);
  }
  webRefreshToken = webAccessToken = null;
  observedWebAccess = null;
  revision += 1;
  identityRevision += 1;
  previousAccessTokens.clear();
  notify(null, "logout");
}

function validateTokens({ accessToken, refreshToken = null }) {
  if (typeof accessToken !== "string" || !accessToken.trim() || /\s/.test(accessToken))
    throw new Error("로그인 응답에 유효한 토큰이 없습니다.");
  if (
    refreshToken !== null &&
    (typeof refreshToken !== "string" || !REFRESH_TOKEN.test(refreshToken))
  )
    throw new Error("로그인 응답의 리프레시 토큰이 올바르지 않습니다.");
}
async function loadSession() {
  let record;
  if (Platform.OS !== "web") {
    const raw = await read(STORAGE_KEYS.SESSION);
    if (raw) {
      try {
        record = parseMobileRecord(raw);
        if (!record) throw new Error("Unsupported session");
        if (record.accessToken === null && pendingLogouts(record).length) return null;
        validateTokens(record);
        if (record.expiresAt !== null && !Number.isFinite(record.expiresAt))
          throw new Error("Invalid expiry");
      } catch {
        await removeSession(pendingLogouts(record));
        return null;
      }
    }
  }
  if (!record) {
    const accessToken = await read(STORAGE_KEYS.ACCESS_TOKEN);
    if (Platform.OS === "web") {
      if (observedWebAccess !== undefined && observedWebAccess !== (accessToken || null)) {
        revision += 1;
        identityRevision += 1;
        previousAccessTokens.clear();
        webRefreshToken = webAccessToken = null;
        observedWebAccess = accessToken || null;
        notify(accessToken || null, accessToken ? "login" : "logout");
      }
      observedWebAccess = accessToken || null;
    }
    if (!accessToken) return null;
    const expiry = Number(await read(EXPIRY_KEY));
    record = {
      version: 1,
      accessToken,
      refreshToken:
        Platform.OS === "web" && accessToken === webAccessToken ? webRefreshToken : null,
      expiresAt: Number.isFinite(expiry) && expiry > 0 ? expiry : null,
    };
    if (Platform.OS !== "web") {
      await write(STORAGE_KEYS.SESSION, JSON.stringify(record));
      await Promise.all([remove(STORAGE_KEYS.ACCESS_TOKEN), remove(EXPIRY_KEY)]);
    }
  }
  const refreshable = Platform.OS !== "web" && record.refreshToken;
  if (!refreshable && record.expiresAt && Date.now() >= record.expiresAt) {
    await removeSession(pendingLogouts(record));
    return null;
  }
  scheduleExpiry(refreshable ? null : record.expiresAt);
  return { ...record, revision, identityRevision };
}
async function storeSession(tokens, previousRecord, previousAccessToken) {
  validateTokens(tokens);
  const { accessToken, refreshToken = null, expiresIn } = tokens;
  const expiresAt =
    Number.isFinite(expiresIn) && expiresIn > 0 ? Date.now() + expiresIn * 1000 : null;
  if (Platform.OS === "web") {
    try {
      await write(STORAGE_KEYS.ACCESS_TOKEN, accessToken);
      if (expiresAt) await write(EXPIRY_KEY, String(expiresAt));
      else await remove(EXPIRY_KEY);
    } catch (error) {
      await removeSession();
      throw error;
    }
    webRefreshToken = refreshToken;
    webAccessToken = accessToken;
    observedWebAccess = accessToken;
  } else {
    const logouts = new Set(pendingLogouts(previousRecord));
    const previousRefreshToken = previousRecord?.refreshToken;
    if (
      !previousAccessToken &&
      typeof previousRefreshToken === "string" &&
      REFRESH_TOKEN.test(previousRefreshToken)
    )
      logouts.add(previousRefreshToken);
    logouts.delete(refreshToken);
    await write(
      STORAGE_KEYS.SESSION,
      JSON.stringify({
        version: 1,
        accessToken,
        refreshToken,
        expiresAt,
        ...(previousAccessToken &&
          previousRecord?.chatBinding && { chatBinding: previousRecord.chatBinding }),
        ...(logouts.size && { pendingLogouts: [...logouts] }),
      })
    );
    if (!previousAccessToken && previousRecord?.chatBinding) await eraseVault().catch(() => {});
    // 새 레코드가 있으면 legacy 키는 더 이상 읽지 않는다.
    await Promise.all([remove(STORAGE_KEYS.ACCESS_TOKEN), remove(EXPIRY_KEY)]).catch(() => {});
  }
  revision += 1;
  if (previousAccessToken) previousAccessTokens.add(previousAccessToken);
  else {
    identityRevision += 1;
    previousAccessTokens.clear();
  }
  scheduleExpiry(Platform.OS !== "web" && refreshToken ? null : expiresAt);
  notify(accessToken, previousAccessToken ? "refresh" : "login");
  return accessToken;
}
function readSession() {
  // Another tab can replace localStorage without using our queue.
  if (Platform.OS === "web") return withSessionStorage(loadSession);
  if (mobileRead) return mobileRead;
  const pending = withSessionStorage(loadSession);
  mobileRead = pending;
  const release = () => {
    if (mobileRead === pending) mobileRead = undefined;
  };
  pending.then(release, release);
  return pending;
}
export async function getSession(expectedToken) {
  const current = await readSession();
  if (
    expectedToken !== undefined &&
    expectedToken !== current?.accessToken &&
    !previousAccessTokens.has(expectedToken)
  )
    return null;
  if (!current) return null;
  const { pendingLogouts: _pending, chatBinding: _binding, ...snapshot } = current;
  return snapshot;
}
export function saveSession(tokens, signal) {
  return withSessionStorage(async () => {
    const previous = Platform.OS === "web" ? null : await readMobileRecord();
    if (signal?.aborted) return null;
    return storeSession(tokens, previous);
  });
}
export function replaceSession(expectedRevision, tokens) {
  return withSessionStorage(async () => {
    const current = await loadSession();
    if (!current || current.revision !== expectedRevision) return false;
    await storeSession(tokens, current, current.accessToken);
    return true;
  });
}
export function clearSession(expectedToken) {
  return withSessionStorage(async () => {
    const current = await loadSession();
    if (expectedToken !== undefined && current?.accessToken !== expectedToken) return;
    await removeSession(pendingLogouts(current));
  });
}
export function clearSessionIfCurrent(expectedRevision, { retryLogout = false } = {}) {
  return withSessionStorage(async () => {
    const current = await loadSession();
    if (!current || current.revision !== expectedRevision) return false;
    const logouts = new Set(pendingLogouts(current));
    if (retryLogout && current.refreshToken) logouts.add(current.refreshToken);
    await removeSession([...logouts]);
    return true;
  });
}
export function clearSessionForIdentity(expectedIdentityRevision) {
  return withSessionStorage(async () => {
    const current = await loadSession();
    if (!current || current.identityRevision !== expectedIdentityRevision) return false;
    await removeSession(pendingLogouts(current));
    return true;
  });
}
export function getPendingSessionLogouts() {
  return withSessionStorage(async () => pendingLogouts(await readMobileRecord()));
}
export function forgetPendingSessionLogout(token) {
  return withSessionStorage(async () => {
    const record = await readMobileRecord();
    const logouts = pendingLogouts(record);
    if (!logouts.includes(token)) return;
    const remaining = logouts.filter(entry => entry !== token);
    if (remaining.length) record.pendingLogouts = remaining;
    else delete record.pendingLogouts;
    if (!remaining.length && record.accessToken === null) await remove(STORAGE_KEYS.SESSION);
    else await write(STORAGE_KEYS.SESSION, JSON.stringify(record));
  });
}
export function withCurrentSession(expectedIdentityRevision, task) {
  return withSessionStorage(async () => {
    const current = await loadSession();
    if (!current || current.identityRevision !== expectedIdentityRevision)
      throw Object.assign(new Error("로그인 세션이 변경되었습니다."), { code: "SESSION_CHANGED" });
    return task();
  });
}
export async function getAccessToken() {
  return (await getSession())?.accessToken || null;
}

// Bind only a server-confirmed profile. Rotation keeps this opaque ID, login never does.
export function withChatBinding(identity, task) {
  return withSessionStorage(async () => {
    const record = await loadSession();
    if (!record || record.identityRevision !== identity || Platform.OS === "web") return;
    const update = async binding => {
      const { revision: _revision, identityRevision: _identity, ...stored } = record;
      await write(STORAGE_KEYS.SESSION, JSON.stringify({ ...stored, chatBinding: binding }));
    };
    return task(record.chatBinding, update);
  });
}
