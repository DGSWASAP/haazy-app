const createLoader = require("../tests/helpers/load-module.cjs");

async function harness(mocks = {}) {
  const load = createLoader(mocks);
  const session = load("src/services/session.js");
  await session.saveSession({ accessToken: "account-a" });
  const { revision } = await session.getSession();
  return { cache: load("src/services/userStatsCache.js"), session, revision };
}

test("cross_account_cache_isolation_and_unknown_values_are_not_zero", async () => {
  const { cache, session, revision } = await harness();
  await cache.setCachedUserStats(1, { points: 7500, errandsCount: 12, postsCount: 8 }, revision);
  expect(await cache.getCachedUserStats(2, revision)).toBeNull();
  expect(await cache.getCachedUserStats(1, revision)).toMatchObject({
    ownerId: 1,
    points: 7500,
    heldPoints: null,
    errandsCount: 12,
    postsCount: 8,
  });
  await session.clearSession();
});

test("late_cache_write_is_rejected_after_new_login", async () => {
  const { cache, session, revision } = await harness();
  const nextLogin = session.saveSession({ accessToken: "account-b" });
  const staleWrite = cache.setCachedUserStats(1, { points: 9999 }, revision);
  await nextLogin;
  expect(await staleWrite).toBe(false);
  const next = await session.getSession();
  expect(await cache.getCachedUserStats(1, next.revision)).toBeNull();
  await session.clearSession();
});

test("legacy_unowned_cache_is_ignored_and_preview_does_not_change_server_balance", async () => {
  const storage = new Map([
    ["userStatsCache", JSON.stringify({ points: 12345, nickname: "이전 계정" })],
  ]);
  const { cache, session, revision } = await harness({
    "react-native": { Platform: { OS: "ios" } },
    "expo-secure-store": {
      getItemAsync: async key => storage.get(key) || null,
      setItemAsync: async (key, value) => storage.set(key, value),
      deleteItemAsync: async key => storage.delete(key),
    },
  });
  expect(await cache.getCachedUserStats(1, revision)).toBeNull();
  await cache.setCachedUserStats(1, { points: 100 }, revision);
  await cache.setPreviewPointsDelta(1, 500, revision);
  expect(await cache.getCachedUserStats(1, revision)).toMatchObject({
    points: 100,
    previewPointsDelta: 500,
  });
  await cache.clearCachedUserStats(1);
  expect(await cache.getCachedUserStats(1, revision)).toBeNull();
  await session.clearSession();
});

test("native_AsyncStorage_is_reused_when_linked", async () => {
  const storage = new Map();
  const { cache, session, revision } = await harness({
    "react-native": { Platform: { OS: "ios" }, NativeModules: { RNCAsyncStorage: {} } },
    "@react-native-async-storage/async-storage": {
      getItem: async key => storage.get(key) || null,
      setItem: async (key, value) => storage.set(key, value),
      removeItem: async key => storage.delete(key),
    },
  });
  await cache.setCachedUserStats(1, { points: 100 }, revision);
  expect(await cache.getCachedUserStats(1, revision)).toMatchObject({ points: 100 });
  expect([...storage.keys()]).toEqual(["userStatsCache.v2.1"]);
  await session.clearSession();
});
