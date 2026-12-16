const { test } = require("node:test");
const assert = require("node:assert/strict");
const createLoader = require("./helpers/load-module.cjs");

function sessionHarness({
  platform = "web",
  storage = new Map(),
  failWrite = () => false,
  readMobile = async key => storage.get(key) || null,
} = {}) {
  const put = async (key, value) => {
    if (failWrite(key)) throw new Error("storage failed");
    storage.set(key, value);
  };
  const storageListeners = new Set();
  const localStorage = {
    getItem: key => storage.get(key) || null,
    setItem: (key, value) => storage.set(key, value),
    removeItem: key => storage.delete(key),
  };
  const session = createLoader(
    {
      "react-native": { Platform: { OS: platform } },
      "expo-secure-store": {
        getItemAsync: readMobile,
        setItemAsync: put,
        deleteItemAsync: async key => storage.delete(key),
      },
    },
    {
      globalThis: {
        localStorage,
        addEventListener: (_, listener) => storageListeners.add(listener),
        removeEventListener: (_, listener) => storageListeners.delete(listener),
      },
    }
  )("src/services/session.js");
  return {
    session,
    storage,
    storageListeners,
    async dispatchStorageChange(key, storageArea = localStorage) {
      for (const listener of storageListeners) listener({ key, storageArea });
      await session.withSessionStorage(() => {});
    },
  };
}

const refreshToken = "a".repeat(43);

test("overlapping native session reads share storage but validate each caller independently", async () => {
  let reads = 0;
  const storage = new Map();
  const { session } = sessionHarness({
    platform: "android",
    storage,
    readMobile: async key => {
      reads++;
      return storage.get(key) || null;
    },
  });
  await session.saveSession({ accessToken: "previous", refreshToken });
  await session.saveSession({ accessToken: "current", refreshToken: "b".repeat(43) });
  const current = await session.getSession();
  await session.replaceSession(current.revision, { accessToken: "rotated" });
  reads = 0;
  const [old, currentKey, rotated, token, snapshot] = await Promise.all([
    session.getSession("previous"),
    session.getSession("current"),
    session.getSession("rotated"),
    session.getAccessToken(),
    session.getSession(),
  ]);
  assert.equal(reads, 1);
  assert.equal(old, null);
  assert.equal(token, "rotated");
  assert.equal(currentKey.accessToken, token);
  assert.equal(rotated.accessToken, token);
  assert.equal(Object.hasOwn(snapshot, "pendingLogouts"), false);
  rotated.accessToken = "changed locally";
  assert.equal(snapshot.accessToken, token);
  assert.equal((await session.getSession()).accessToken, token);
  assert.equal(reads, 2);
});

test("queued session writes and sign out separate in-flight reads, even before storage resolves", async () => {
  const { session } = sessionHarness({ platform: "ios" });
  await session.saveSession({ accessToken: "first" });
  const before = session.getSession();
  const login = session.saveSession({ accessToken: "second" });
  const second = session.getSession();
  const stale = session.getSession("first");
  const logout = session.clearSession();
  const after = session.getSession();
  assert.equal((await before).accessToken, "first");
  await login;
  assert.equal((await second).accessToken, "second");
  assert.equal(await stale, null);
  await logout;
  assert.equal(await after, null);
});

test("a rejected native read reaches all waiters and never poisons the next attempt", async () => {
  let reads = 0;
  const { session } = sessionHarness({
    platform: "ios",
    readMobile: async () => {
      if (++reads === 1) throw new Error("read unavailable");
      return JSON.stringify({ version: 1, accessToken: "recovered", expiresAt: null });
    },
  });
  await Promise.all([
    assert.rejects(session.getSession(), /read unavailable/),
    assert.rejects(session.getAccessToken(), /read unavailable/),
  ]);
  assert.equal(await session.getAccessToken(), "recovered");
  assert.equal(reads, 2);
});

test("parallel web callers still observe changes from other tabs", async () => {
  let reads = 0;
  const storage = new Map();
  storage.get = key => (key === "userToken" ? ["first", "second"][reads++] : null);
  const { session } = sessionHarness({ storage });
  const [first, second] = await Promise.all([session.getSession(), session.getSession()]);
  assert.equal(first.accessToken, "first");
  assert.equal(second.accessToken, "second");
  assert.notEqual(first.identityRevision, second.identityRevision);
});

test("legacy_session_migrates_only_after_new_record_is_saved", async () => {
  const storage = new Map([
    ["userToken", "legacy"],
    ["haazyTokenExpiresAt", String(Date.now() + 3600000)],
  ]);
  let broken = true;
  const { session } = sessionHarness({ platform: "ios", storage, failWrite: () => broken });
  await assert.rejects(() => session.getSession(), /storage failed/);
  assert.equal(storage.get("userToken"), "legacy");
  broken = false;
  assert.equal((await session.getSession()).accessToken, "legacy");
  assert.equal(storage.has("userToken"), false);
  assert.equal(storage.has("haazyTokenExpiresAt"), false);
});

test("rotated_pair_commits_together_and_failed_write_preserves_current_session", async () => {
  let broken = false;
  const { session, storage } = sessionHarness({ platform: "android", failWrite: () => broken });
  await session.saveSession({ accessToken: "account-a", refreshToken, expiresIn: 3600 });
  const first = await session.getSession();
  broken = true;
  await assert.rejects(
    () =>
      session.replaceSession(first.revision, {
        accessToken: "rotated",
        refreshToken: "b".repeat(43),
        expiresIn: 3600,
      }),
    /storage failed/
  );
  assert.equal((await session.getSession()).accessToken, "account-a");
  assert.equal((await session.getSession()).refreshToken, refreshToken);
  broken = false;
  assert.equal(
    await session.replaceSession(first.revision, {
      accessToken: "rotated",
      refreshToken: "b".repeat(43),
      expiresIn: 3600,
    }),
    true
  );
  const next = await session.getSession();
  assert.equal(next.accessToken, "rotated");
  assert.equal(next.refreshToken, "b".repeat(43));
  assert.equal(storage.size, 1);
  await session.clearSession();
});

test("stale_revision_cannot_clear_or_write_another_accounts_cache", async () => {
  const { session } = sessionHarness({ platform: "ios" });
  await session.saveSession({ accessToken: "a", refreshToken });
  const old = await session.getSession();
  await session.saveSession({ accessToken: "b", refreshToken });
  assert.equal(await session.clearSessionIfCurrent(old.revision), false);
  assert.equal(
    await session.replaceSession(old.revision, { accessToken: "wrong", refreshToken }),
    false
  );
  let wrote = false;
  await assert.rejects(
    () =>
      session.withCurrentSession(old.revision, () => {
        wrote = true;
      }),
    error => error.code === "SESSION_CHANGED"
  );
  assert.equal(wrote, false);
  assert.equal((await session.getSession()).accessToken, "b");
  await session.clearSession();
});

test("web_refresh_is_memory_only_and_not_restored_in_another_tab", async () => {
  const { session, storage } = sessionHarness();
  await session.saveSession({ accessToken: "web-token", refreshToken });
  assert.equal((await session.getSession()).refreshToken, refreshToken);
  assert.ok([...storage.values()].every(value => !String(value).includes(refreshToken)));
  const reloaded = sessionHarness({ storage }).session;
  assert.equal((await reloaded.getSession()).refreshToken, null);
  await session.clearSession();
});

test("expired_refreshable_session_remains_available_without_an_expiry_timer_loop", async () => {
  const { session } = sessionHarness({ platform: "ios" });
  await session.saveSession({ accessToken: "expired", refreshToken, expiresIn: 0.001 });
  await new Promise(resolve => setTimeout(resolve, 5));
  assert.equal((await session.getSession()).refreshToken, refreshToken);
  assert.equal(await session.getAccessToken(), "expired");
  await session.clearSession();
});

test("corrupt_mobile_record_and_malformed_refresh_do_not_become_valid_sessions", async () => {
  const { session, storage } = sessionHarness({ platform: "ios" });
  const keys = createLoader()("src/constants/storageKeys.js").STORAGE_KEYS;
  storage.set(keys.SESSION, "{bad-json");
  assert.equal(await session.getSession(), null);
  await assert.rejects(
    () => session.saveSession({ accessToken: "token", refreshToken: "invalid" }),
    /리프레시/
  );
  assert.equal(await session.getSession(), null);
});

test("a delayed 401 from an older session cannot sign out the new account", async () => {
  const { session } = sessionHarness();
  await session.saveSession({ accessToken: "new-token", expiresIn: 3600 });
  await session.clearSession("old-token");
  assert.equal(await session.getAccessToken(), "new-token");
  await session.clearSession("new-token");
  assert.equal(await session.getAccessToken(), null);
});

test("expiration notifies mounted screens and removes the stored token", async () => {
  const { session, storage } = sessionHarness();
  const updates = [];
  const unsubscribe = session.subscribeSession(token => updates.push(token));
  await session.saveSession({ accessToken: "token", expiresIn: 3600 });
  storage.set("haazyTokenExpiresAt", String(Date.now() - 1));
  assert.equal(await session.getAccessToken(), null);
  assert.deepEqual(updates, ["token", null]);
  assert.equal(storage.has("userToken"), false);
  unsubscribe();
});

test("another_web_tabs_login_invalidates_old_revision_before_conditional_clear", async () => {
  const storage = new Map();
  const first = sessionHarness({ storage }).session;
  const second = sessionHarness({ storage }).session;
  await first.saveSession({ accessToken: "account-a", refreshToken });
  const before = await first.getSession();
  await second.saveSession({ accessToken: "account-b", refreshToken: "b".repeat(43) });
  assert.equal(await first.clearSessionIfCurrent(before.revision), false);
  assert.equal(await second.getAccessToken(), "account-b");
  assert.equal((await first.getSession()).refreshToken, null);
  await second.clearSession();
});

test("web session subscribers observe login and logout from another tab without a request", async () => {
  const first = sessionHarness();
  const second = sessionHarness({ storage: first.storage });
  await first.session.saveSession({ accessToken: "account-a", refreshToken });
  const updates = [];
  const unsubscribe = first.session.subscribeSession((token, { reason }) =>
    updates.push([token, reason])
  );
  const unsubscribeOther = first.session.subscribeSession(() => {});
  assert.equal(first.storageListeners.size, 1);
  await second.session.saveSession({ accessToken: "account-b" });
  await first.dispatchStorageChange("unrelated");
  await first.dispatchStorageChange("userToken", {});
  assert.deepEqual(updates, []);
  await first.dispatchStorageChange("userToken");
  assert.deepEqual(updates, [["account-b", "login"]]);

  first.storage.clear();
  await first.dispatchStorageChange(null);
  assert.deepEqual(updates, [
    ["account-b", "login"],
    [null, "logout"],
  ]);
  unsubscribeOther();
  assert.equal(first.storageListeners.size, 1);
  unsubscribe();
  assert.equal(first.storageListeners.size, 0);
});

test("pending mobile logouts survive token rotation, sign out and app restart", async () => {
  const { session, storage } = sessionHarness({ platform: "android" });
  const second = "b".repeat(43);
  const rotated = "c".repeat(43);
  await session.saveSession({ accessToken: "account-a", refreshToken });
  await session.saveSession({ accessToken: "account-b", refreshToken: second });
  const current = await session.getSession();
  assert.equal(Object.hasOwn(current, "pendingLogouts"), false);
  assert.ok(
    await session.replaceSession(current.revision, {
      accessToken: "rotated",
      refreshToken: rotated,
    })
  );
  await session.clearSessionIfCurrent((await session.getSession()).revision, { retryLogout: true });

  const restarted = sessionHarness({ platform: "android", storage }).session;
  assert.equal(await restarted.getSession(), null);
  assert.deepEqual(Array.from(await restarted.getPendingSessionLogouts()), [refreshToken, rotated]);
  await restarted.forgetPendingSessionLogout(refreshToken);
  await restarted.forgetPendingSessionLogout(rotated);
  assert.equal(storage.has("haazySessionV1"), false);
});
