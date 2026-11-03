import { NativeModules, Platform, TurboModuleRegistry } from "react-native";
import { STORAGE_KEYS } from "../constants/storageKeys";

/**
 * 안전한 비민감 사용자 활동 수치 캐시 헬퍼 (SWR 패턴)
 * - 주의: 포인트 등은 화면 깜빡임 방지용 '낙관적 UI 캐시'이며, 실제 원본은 항상 서버 API입니다.
 * - 네이티브 모듈(AsyncStorage)이 링크되지 않은 환경(빌드 전 개발 클라이언트)에서도
 *   크래시 없이 SecureStore 및 localStorage로 안전하게 폴백합니다.
 */

const memoryStore = new Map();
let cachedStorageClient = null;

/**
 * 네이티브 바이너리에 AsyncStorage 모듈이 실제로 컴파일/링크되어 있는지 확인
 * (링크되어 있지 않은 상태에서 require()를 호출하면 Metro LogBox에 NativeModule null 에러가 발생하므로 사전에 감지)
 */
function hasNativeAsyncStorage() {
  if (Platform.OS === "web") return false;
  try {
    if (TurboModuleRegistry && typeof TurboModuleRegistry.get === "function") {
      const turbo =
        TurboModuleRegistry.get("PlatformLocalStorage") ||
        TurboModuleRegistry.get("RNC_AsyncSQLiteDBStorage") ||
        TurboModuleRegistry.get("RNCAsyncStorage") ||
        TurboModuleRegistry.get("AsyncSQLiteDBStorage") ||
        TurboModuleRegistry.get("AsyncLocalStorage");
      if (turbo) return true;
    }
  } catch {
    // 무시
  }
  return Boolean(
    NativeModules &&
    (NativeModules.PlatformLocalStorage ||
      NativeModules.RNC_AsyncSQLiteDBStorage ||
      NativeModules.RNCAsyncStorage ||
      NativeModules.AsyncSQLiteDBStorage ||
      NativeModules.AsyncLocalStorage)
  );
}

function initStorageClient() {
  // 1. 웹 브라우저 환경
  if (Platform.OS === "web") {
    if (typeof globalThis.localStorage !== "undefined" && globalThis.localStorage) {
      return {
        getItem: async key => globalThis.localStorage.getItem(key),
        setItem: async (key, value) => {
          globalThis.localStorage.setItem(key, value);
        },
        removeItem: async key => {
          globalThis.localStorage.removeItem(key);
        },
      };
    }
    return {
      getItem: async key => memoryStore.get(key) || null,
      setItem: async (key, value) => {
        memoryStore.set(key, String(value));
      },
      removeItem: async key => {
        memoryStore.delete(key);
      },
    };
  }

  // 2. 네이티브 환경에서 AsyncStorage 바이너리가 실제로 링크된 경우에만 호출
  if (hasNativeAsyncStorage()) {
    try {
      const asyncModule = require("@react-native-async-storage/async-storage");
      const client = asyncModule?.default || asyncModule;
      if (client && typeof client.getItem === "function") {
        return client;
      }
    } catch {
      // 폴백으로 진행
    }
  }

  // 3. 앱 바이너리에 기본 탑재되어 있는 expo-secure-store로 폴백 (재빌드 불필요)
  try {
    const SecureStore = require("expo-secure-store");
    if (SecureStore && typeof SecureStore.getItemAsync === "function") {
      return {
        getItem: async key => SecureStore.getItemAsync(key),
        setItem: async (key, value) => SecureStore.setItemAsync(key, value),
        removeItem: async key => SecureStore.deleteItemAsync(key),
      };
    }
  } catch {
    // SecureStore 폴백 실패 시 인메모리로 진행
  }

  // 4. 인메모리 스토리지 최종 폴백
  return {
    getItem: async key => memoryStore.get(key) || null,
    setItem: async (key, value) => {
      memoryStore.set(key, String(value));
    },
    removeItem: async key => {
      memoryStore.delete(key);
    },
  };
}

function getStorageClient() {
  if (!cachedStorageClient) {
    cachedStorageClient = initStorageClient();
  }
  return cachedStorageClient;
}

async function getItem(key) {
  try {
    const storage = getStorageClient();
    return await storage.getItem(key);
  } catch {
    return memoryStore.get(key) || null;
  }
}

async function setItem(key, value) {
  try {
    const storage = getStorageClient();
    await storage.setItem(key, value);
  } catch {
    memoryStore.set(key, String(value));
  }
}

async function removeItem(key) {
  try {
    const storage = getStorageClient();
    await storage.removeItem(key);
  } catch {
    memoryStore.delete(key);
  }
}

/**
 * 캐시된 사용자 프로필/통계 정보 조회
 */
export async function getCachedUserStats() {
  try {
    const raw = await getItem(STORAGE_KEYS.USER_STATS_CACHE);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/**
 * 서버에서 받아온 최신 사용자 통계 정보 로컬 캐시에 저장
 */
export async function setCachedUserStats(stats) {
  if (!stats || typeof stats !== "object") return;
  try {
    const payload = {
      name: stats.name ?? "박찬우",
      nickname: stats.nickname ?? "박찬우",
      tier: stats.tier ?? "실버",
      points: Number.isFinite(stats.points) ? stats.points : 0,
      errandsCount: Number.isFinite(stats.errandsCount) ? stats.errandsCount : 0,
      postsCount: Number.isFinite(stats.postsCount) ? stats.postsCount : 0,
      updatedAt: Date.now(),
    };
    await setItem(STORAGE_KEYS.USER_STATS_CACHE, JSON.stringify(payload));
  } catch {
    // 캐싱 실패 무시
  }
}

/**
 * 로그아웃 시 캐시된 통계 정보 정리
 */
export async function clearCachedUserStats() {
  await removeItem(STORAGE_KEYS.USER_STATS_CACHE);
}
