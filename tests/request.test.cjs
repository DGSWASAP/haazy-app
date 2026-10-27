const { test } = require("node:test");
const assert = require("node:assert/strict");
const createLoader = require("./helpers/load-module.cjs");

function harness(fetch) {
  let timeout,
    cleared = false;
  const load = createLoader(
    {
      "expo-secure-store": {},
      "react-native": { Platform: { OS: "web" } },
      "../session": { getAccessToken: async () => "token", clearSession: async () => {} },
    },
    {
      process: { env: { EXPO_PUBLIC_API_BASE_URL: "https://api.example.com" } },
      fetch,
      setTimeout: callback => {
        timeout = callback;
        return 1;
      },
      clearTimeout: () => {
        cleared = true;
      },
    }
  );
  return {
    request: load("src/services/api/api.js").request,
    expire: () => timeout(),
    cleared: () => cleared,
  };
}
for (const timedOut of [false, true]) {
  test(`request cancellation cleans up timers (timeout=${timedOut})`, async () => {
    let started;
    const ready = new Promise(resolve => {
      started = resolve;
    });
    const h = harness(async (url, { signal }) => {
      started();
      return new Promise((resolve, reject) => {
        signal.addEventListener("abort", () =>
          reject(Object.assign(new Error("Aborted"), { name: "AbortError" }))
        );
      });
    });
    const controller = new AbortController();
    const request = h.request("/test", undefined, { signal: controller.signal });
    await ready;
    if (timedOut) h.expire();
    else controller.abort();
    await assert.rejects(request, error =>
      timedOut ? error.status === 0 && /초과/.test(error.message) : error.name === "AbortError"
    );
    assert.equal(h.cleared(), true);
  });
}
