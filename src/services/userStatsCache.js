import { NativeModules, Platform, TurboModuleRegistry } from "react-native";
import { STORAGE_KEYS } from "../constants/storageKeys";
import { getSession, withCurrentSession, withSessionStorage } from "./session";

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

async function getItem(key, strict) {
  try {
    const storage = getStorageClient();
    return await storage.getItem(key);
  } catch (error) {
    if (strict && !memoryStore.has(key)) throw error;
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
    // 저장소를 사용할 수 없어도 메모리 사본은 정리한다.
  }
  memoryStore.delete(key);
}

const cacheKey = ownerId => `${STORAGE_KEYS.USER_STATS_CACHE}.v2.${ownerId}`;
const validOwner = ownerId => Number.isSafeInteger(ownerId) && ownerId > 0;
const count = value => (Number.isSafeInteger(value) && value >= 0 ? value : null);

async function readOwned(ownerId, strict = false) {
  const raw = await getItem(cacheKey(ownerId), strict);
  if (raw == null) return null;
  const cached = JSON.parse(raw);
  const owned = cached?.version === 2 && cached.ownerId === ownerId;
  const preview = count(cached?.previewPointsDelta);
  if (strict && (!owned || preview === null))
    throw new Error("저장된 충전 체험 포인트를 확인할 수 없습니다.");
  if (!owned) return null;
  return {
    version: 2,
    ownerId,
    updatedAt: cached.updatedAt,
    points: count(cached.points),
    heldPoints: count(cached.heldPoints),
    errandsCount: count(cached.errandsCount),
    postsCount: count(cached.postsCount),
    previewPointsDelta: preview ?? 0,
  };
}
export async function getCachedUserStats(ownerId, identityRevision, { strict = false } = {}) {
  if (!validOwner(ownerId)) return null;
  try {
    // 사용자별 키의 읽기는 세션 쓰기 대기열을 점유하지 않는다. 읽는 동안 바뀐 로그인도 거절한다.
    const before = await getSession();
    if (!before || before.identityRevision !== identityRevision)
      throw new Error("로그인이 변경되었습니다.");
    const cached = await readOwned(ownerId, strict);
    const after = await getSession();
    if (!after || after.identityRevision !== identityRevision)
      throw new Error("로그인이 변경되었습니다.");
    return cached;
  } catch (error) {
    if (strict) throw error;
    return null;
  }
}
export async function setCachedUserStats(ownerId, stats, identityRevision) {
  if (!validOwner(ownerId) || !stats || typeof stats !== "object") return false;
  try {
    return await withCurrentSession(identityRevision, async () => {
      const previous = await readOwned(ownerId);
      const payload = {
        version: 2,
        ownerId,
        updatedAt: Date.now(),
        points: count(stats.points),
        heldPoints: count(stats.heldPoints),
        errandsCount: count(stats.errandsCount),
        postsCount: count(stats.postsCount),
        previewPointsDelta: previous?.previewPointsDelta ?? 0,
      };
      await setItem(cacheKey(ownerId), JSON.stringify(payload));
      return true;
    });
  } catch {
    return false;
  }
}
export async function setPreviewPointsDelta(ownerId, delta, identityRevision) {
  if (!validOwner(ownerId) || count(delta) === null) return false;
  try {
    return await withCurrentSession(identityRevision, async () => {
      const previous = await readOwned(ownerId);
      await setItem(
        cacheKey(ownerId),
        JSON.stringify({
          ...previous,
          version: 2,
          ownerId,
          updatedAt: Date.now(),
          previewPointsDelta: delta,
        })
      );
      return true;
    });
  } catch {
    return false;
  }
}
export function clearCachedUserStats(ownerId) {
  return withSessionStorage(async () => {
    if (validOwner(ownerId)) await removeItem(cacheKey(ownerId));
    await removeItem(STORAGE_KEYS.USER_STATS_CACHE);
  });
}

export function clearDisplayCache(ownerId, identityRevision) {
  if (!validOwner(ownerId)) return Promise.reject(new Error("사용자를 확인해주세요."));
  return withCurrentSession(identityRevision, async () => {
    const previous = await readOwned(ownerId);
    if (!previous) return;
    // 체험 포인트는 사용자 입력이므로 표시용 캐시를 지워도 보존한다.
    const payload = JSON.stringify({
      version: 2,
      ownerId,
      previewPointsDelta: previous.previewPointsDelta,
    });
    await getStorageClient().setItem(cacheKey(ownerId), payload);
    memoryStore.set(cacheKey(ownerId), payload);
  });
}
