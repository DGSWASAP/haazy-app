import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import { STORAGE_KEYS } from "../constants/storageKeys";
const EXPIRY_KEY = "haazyTokenExpiresAt";
const listeners = new Set();
let storageTask = Promise.resolve();
let expiryTimer;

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
function serialized(task) {
  const result = storageTask.then(task, task);
  storageTask = result.catch(() => {});
  return result;
}
function notify(token) {
  for (const listener of listeners) listener(token);
}
export function subscribeSession(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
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
async function removeSession() {
  clearTimeout(expiryTimer);
  await Promise.all([remove(STORAGE_KEYS.ACCESS_TOKEN), remove(EXPIRY_KEY)]);
  notify(null);
}
export function clearSession(expectedToken) {
  return serialized(async () => {
    if (expectedToken !== undefined && (await read(STORAGE_KEYS.ACCESS_TOKEN)) !== expectedToken)
      return;
    await removeSession();
  });
}
export function saveSession({ accessToken, expiresIn }) {
  return serialized(async () => {
    if (typeof accessToken !== "string" || !accessToken.trim())
      throw new Error("로그인 응답에 토큰이 없습니다.");
    try {
      await write(STORAGE_KEYS.ACCESS_TOKEN, accessToken);
      if (Number.isFinite(expiresIn) && expiresIn > 0)
        await write(EXPIRY_KEY, String(Date.now() + expiresIn * 1000));
      else await remove(EXPIRY_KEY);
    } catch (error) {
      await removeSession();
      throw error;
    }
    scheduleExpiry(Number(await read(EXPIRY_KEY)));
    notify(accessToken);
    return accessToken;
  });
}
export function getAccessToken() {
  return serialized(async () => {
    const expiry = Number(await read(EXPIRY_KEY));
    if (expiry && Date.now() >= expiry) {
      await removeSession();
      return null;
    }
    scheduleExpiry(expiry);
    return (await read(STORAGE_KEYS.ACCESS_TOKEN)) || null;
  });
}
