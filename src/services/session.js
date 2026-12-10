import { Platform } from "react-native";
import { STORAGE_KEYS } from "../constants/storageKeys";

let SecureStore = null;
try {
  SecureStore = require("expo-secure-store");
} catch {}

const memoryStore = new Map();
const EXPIRY_KEY = "haazyTokenExpiresAt";

async function read(key) {
  if (Platform.OS === "web") {
    return globalThis.localStorage?.getItem(key) ?? null;
  }
  if (SecureStore?.getItemAsync) {
    try {
      return await SecureStore.getItemAsync(key);
    } catch {}
  }
  return memoryStore.get(key) ?? null;
}

async function write(key, value) {
  if (Platform.OS === "web") {
    globalThis.localStorage?.setItem(key, value);
  } else if (SecureStore?.setItemAsync) {
    try {
      await SecureStore.setItemAsync(key, value);
      return;
    } catch {}
  }
  memoryStore.set(key, value);
}

async function remove(key) {
  if (Platform.OS === "web") {
    globalThis.localStorage?.removeItem(key);
  } else if (SecureStore?.deleteItemAsync) {
    try {
      await SecureStore.deleteItemAsync(key);
      return;
    } catch {}
  }
  memoryStore.delete(key);
}

export async function clearSession() {
  await Promise.all([remove(STORAGE_KEYS.ACCESS_TOKEN), remove(EXPIRY_KEY)]);
}

export async function saveSession({ accessToken, expiresIn }) {
  if (typeof accessToken !== "string" || !accessToken.trim())
    throw new Error("로그인 응답에 토큰이 없습니다.");
  await write(STORAGE_KEYS.ACCESS_TOKEN, accessToken);
  if (Number.isFinite(expiresIn) && expiresIn > 0)
    await write(EXPIRY_KEY, String(Date.now() + expiresIn * 1000));
  else await remove(EXPIRY_KEY);
  return accessToken;
}

export async function getAccessToken() {
  const expiry = Number(await read(EXPIRY_KEY));
  if (expiry && Date.now() >= expiry) {
    await clearSession();
    return null;
  }
  return read(STORAGE_KEYS.ACCESS_TOKEN);
}
