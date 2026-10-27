const { test } = require("node:test");
const assert = require("node:assert/strict");
const createLoader = require("./helpers/load-module.cjs");

function sessionHarness() {
  const storage = new Map();
  const session = createLoader(
    {
      "react-native": { Platform: { OS: "web" } },
      "expo-secure-store": {},
    },
    {
      globalThis: {
        localStorage: {
          getItem: key => storage.get(key) || null,
          setItem: (key, value) => storage.set(key, value),
          removeItem: key => storage.delete(key),
        },
      },
    }
  )("src/services/session.js");
  return { session, storage };
}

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
