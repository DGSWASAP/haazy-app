const createLoader = require("../tests/helpers/load-module.cjs");

test("cleared_cache_cannot_reappear_from_memory_after_storage_read_failure", async () => {
  let failRead = false;
  const store = new Map();
  const { cache, revision } = await harness({
    "react-native": { Platform: { OS: "ios" } },
    "expo-secure-store": {
      getItemAsync: async key => {
        if (failRead && key.startsWith("userStatsCache")) throw new Error("read failed");
        return store.get(key) || null;
      },
      setItemAsync: async (key, value) => store.set(key, value),
      deleteItemAsync: async key => store.delete(key),
    },
  });
  await cache.setPreviewPointsDelta(1, 500, revision);
  await cache.clearDisplayCache(1, revision);
  await cache.clearCachedUserStats(1);
  failRead = true;
  expect(await cache.getCachedUserStats(1, revision)).toBeNull();
  await expect(cache.getCachedUserStats(1, revision, { strict: true })).rejects.toThrow(
    "read failed"
  );
});

test("point reads do not hold the session queue and reject a late result after switching account", async () => {
  const started = Promise.withResolvers();
  const pending = Promise.withResolvers();
  const { cache, session, revision } = await harness({
    "react-native": { Platform: { OS: "android" }, NativeModules: { RNCAsyncStorage: {} } },
    "@react-native-async-storage/async-storage": {
      getItem: async () => {
        started.resolve();
        return pending.promise;
      },
    },
  });
  const reading = cache.getCachedUserStats(1, revision, { strict: true });
  await started.promise;
  await session.saveSession({ accessToken: "second-login" });
  pending.resolve(JSON.stringify({ version: 2, ownerId: 1, previewPointsDelta: 500 }));
  await expect(reading).rejects.toThrow(/로그인/);
});

test("a missing preview starts empty but a different owner or invalid value cannot be spent as zero", async () => {
  let raw = null;
  const { cache, revision } = await harness({
    "react-native": { Platform: { OS: "android" }, NativeModules: { RNCAsyncStorage: {} } },
    "@react-native-async-storage/async-storage": { getItem: async () => raw },
  });
  const read = () => cache.getCachedUserStats(1, revision, { strict: true });
  await expect(read()).resolves.toBeNull();
  raw = JSON.stringify({ version: 2, ownerId: 2, previewPointsDelta: 200 });
  await expect(read()).rejects.toThrow(/충전 체험/);
  raw = JSON.stringify({ version: 2, ownerId: 1, previewPointsDelta: -100 });
  await expect(read()).rejects.toThrow(/충전 체험/);
});

test("display_cache_clear_propagates_storage_failure", async () => {
  let fail = false;
  const store = new Map();
  const { cache, revision } = await harness({
    "react-native": { Platform: { OS: "ios" } },
    "expo-secure-store": {
      getItemAsync: async key => store.get(key) || null,
      setItemAsync: async (key, value) => {
        if (fail) throw new Error("storage failed");
        store.set(key, value);
      },
      deleteItemAsync: async key => store.delete(key),
    },
  });
  await cache.setPreviewPointsDelta(1, 500, revision);
  fail = true;
  await expect(cache.clearDisplayCache(1, revision)).rejects.toThrow("storage failed");
  expect(await cache.getCachedUserStats(1, revision)).toMatchObject({ previewPointsDelta: 500 });
});

test("display_cache_clear_preserves_session_preview_and_other_accounts", async () => {
  const { cache, session, revision } = await harness();
  await cache.setCachedUserStats(1, { points: 99, postsCount: 2 }, revision);
  await cache.setPreviewPointsDelta(1, 500, revision);
  await cache.setCachedUserStats(2, { points: 77 }, revision);
  await cache.clearDisplayCache(1, revision);
  expect(await cache.getCachedUserStats(1, revision)).toMatchObject({
    points: null,
    postsCount: null,
    previewPointsDelta: 500,
  });
  expect(await cache.getCachedUserStats(2, revision)).toMatchObject({ points: 77 });
  expect((await session.getSession()).accessToken).toBe("account-a");
  await session.saveSession({ accessToken: "account-b" });
  await expect(cache.clearDisplayCache(1, revision)).rejects.toMatchObject({
    code: "SESSION_CHANGED",
  });
});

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

test("logout_cleanup_finishes_before_a_new_logins_successful_cache_write", async () => {
  const storage = new Map();
  let finishDelete, startedDelete;
  const deleting = new Promise(resolve => {
    startedDelete = resolve;
  });
  const deletion = new Promise(resolve => {
    finishDelete = resolve;
  });
  const { cache, session, revision } = await harness({
    "react-native": { Platform: { OS: "ios" }, NativeModules: { RNCAsyncStorage: {} } },
    "@react-native-async-storage/async-storage": {
      getItem: async key => storage.get(key) || null,
      setItem: async (key, value) => storage.set(key, value),
      removeItem: async key => {
        if (key.endsWith(".v2.1")) {
          startedDelete();
          await deletion;
        }
        storage.delete(key);
      },
    },
  });
  await cache.setPreviewPointsDelta(1, 100, revision);
  const clearing = cache.clearCachedUserStats(1);
  await deleting;
  let wrote = false;
  const nextWrite = session.saveSession({ accessToken: "new-login" }).then(async () => {
    const next = await session.getSession();
    await cache.setPreviewPointsDelta(1, 500, next.identityRevision);
    wrote = true;
  });
  try {
    await new Promise(resolve => setImmediate(resolve));
    expect(wrote).toBe(false);
  } finally {
    finishDelete();
    await Promise.all([clearing, nextWrite]);
  }
  expect(
    await cache.getCachedUserStats(1, (await session.getSession()).identityRevision)
  ).toMatchObject({ previewPointsDelta: 500 });
  await session.clearSession();
});

test("same_login_credential_rotation_does_not_turn_owned_cache_into_a_miss", async () => {
  const { cache, session, revision } = await harness();
  await cache.setPreviewPointsDelta(1, 500, revision);
  const before = await session.getSession();
  await session.replaceSession(before.revision, { accessToken: "rotated" });
  expect(await cache.getCachedUserStats(1, before.identityRevision)).toMatchObject({
    previewPointsDelta: 500,
  });
  await session.clearSession();
});
