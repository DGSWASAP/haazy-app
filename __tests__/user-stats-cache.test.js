const createLoader = require("../tests/helpers/load-module.cjs");

describe("User Stats Cache (AsyncStorage SWR)", () => {
  const load = createLoader();
  const { getCachedUserStats, setCachedUserStats, clearCachedUserStats } = load(
    "src/services/userStatsCache.js"
  );

  beforeEach(async () => {
    await clearCachedUserStats();
  });

  test("returns null when cache is empty", async () => {
    const stats = await getCachedUserStats();
    expect(stats).toBeNull();
  });

  test("saves and retrieves user stats from cache", async () => {
    await setCachedUserStats({
      name: "테스트유저",
      tier: "골드",
      points: 7500,
      errandsCount: 12,
      postsCount: 8,
    });

    const cached = await getCachedUserStats();
    expect(cached).not.toBeNull();
    expect(cached.name).toBe("테스트유저");
    expect(cached.tier).toBe("골드");
    expect(cached.points).toBe(7500);
    expect(cached.errandsCount).toBe(12);
    expect(cached.postsCount).toBe(8);
    expect(typeof cached.updatedAt).toBe("number");
  });

  test("clears cached stats on logout", async () => {
    await setCachedUserStats({
      points: 5000,
      errandsCount: 3,
      postsCount: 1,
    });

    await clearCachedUserStats();
    const result = await getCachedUserStats();
    expect(result).toBeNull();
  });

  test("falls back to memory or secure store when AsyncStorage is unlinked/null", async () => {
    const secureMap = new Map();
    const fallbackLoader = createLoader({
      "react-native": {
        Platform: { OS: "ios", select: v => (v ? v.ios || v.default : "ios") },
      },
      "@react-native-async-storage/async-storage": new Proxy(
        {},
        {
          get() {
            throw new Error("[@RNC/AsyncStorage]: NativeModule: AsyncStorage is null.");
          },
        }
      ),
      "expo-secure-store": {
        getItemAsync: async k => secureMap.get(k) || null,
        setItemAsync: async (k, v) => secureMap.set(k, String(v)),
        deleteItemAsync: async k => secureMap.delete(k),
      },
    });

    const fallbackCache = fallbackLoader("src/services/userStatsCache.js");
    await fallbackCache.setCachedUserStats({
      points: 8888,
      errandsCount: 5,
      postsCount: 2,
    });

    const cached = await fallbackCache.getCachedUserStats();
    expect(cached).not.toBeNull();
    expect(cached.points).toBe(8888);
    expect(cached.errandsCount).toBe(5);
  });

  test("uses AsyncStorage when native module is present", async () => {
    const asyncMap = new Map();
    const nativeLoader = createLoader({
      "react-native": {
        Platform: { OS: "ios", select: v => (v ? v.ios || v.default : "ios") },
        NativeModules: { RNCAsyncStorage: {} },
      },
      "@react-native-async-storage/async-storage": {
        getItem: async k => asyncMap.get(k) || null,
        setItem: async (k, v) => asyncMap.set(k, String(v)),
        removeItem: async k => asyncMap.delete(k),
      },
    });

    const nativeCache = nativeLoader("src/services/userStatsCache.js");
    await nativeCache.setCachedUserStats({
      points: 9999,
      errandsCount: 7,
      postsCount: 3,
    });

    const cached = await nativeCache.getCachedUserStats();
    expect(cached).not.toBeNull();
    expect(cached.points).toBe(9999);
    expect(asyncMap.has("userStatsCache")).toBe(true);
  });
});
