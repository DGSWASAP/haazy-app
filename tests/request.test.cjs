const { test } = require("node:test");
const assert = require("node:assert/strict");
const createLoader = require("./helpers/load-module.cjs");
const authContract = require("./fixtures/contracts/auth.openapi.json");

test("API configuration rejects placeholder URLs and still accepts a local backend", () => {
  function apiUrl(baseUrl) {
    return createLoader(
      {},
      { process: { env: { EXPO_PUBLIC_API_BASE_URL: baseUrl } } }
    )("src/services/api/api.js").apiUrl;
  }
  assert.throws(() => apiUrl("example")("/api/info/public"), /EXPO_PUBLIC_API_BASE_URL/);
  assert.throws(() => apiUrl("http://")("/api/info/public"), /EXPO_PUBLIC_API_BASE_URL/);
  assert.throws(
    () => apiUrl("https://backend.example.com/?")("/api/info/public"),
    /EXPO_PUBLIC_API_BASE_URL/
  );
  assert.equal(
    apiUrl("  HTTP://127.0.0.1:43275/  ")("/api/info/public"),
    "http://127.0.0.1:43275/api/info/public"
  );
});

test("an authenticated binary response is released when its login changes before delivery", async () => {
  let owner = { accessToken: "owner", identityRevision: 1, revision: 1 };
  let closed = false;
  const blob = {
    close() {
      closed = true;
    },
  };
  const request = createLoader(
    {
      "../session": { getSession: async () => owner },
      "react-native": { Platform: { OS: "web" } },
    },
    {
      process: { env: { EXPO_PUBLIC_API_BASE_URL: "https://example.com" } },
      fetch: async () => ({
        ok: true,
        status: 200,
        blob: async () => {
          owner = { accessToken: "other", identityRevision: 2, revision: 2 };
          return blob;
        },
      }),
    }
  )("src/services/api/api.js").request;
  await assert.rejects(
    request("/photo", undefined, { responseType: "blob" }),
    error => error.code === "SESSION_CHANGED"
  );
  assert.equal(closed, true);
  assert.equal(owner.accessToken, "other");
});

function harness(fetch) {
  let timeout,
    cleared = false;
  const load = createLoader(
    {
      "expo-secure-store": {},
      "react-native": { Platform: { OS: "web" } },
      "../session": {
        getSession: async () => ({
          accessToken: "token",
          refreshToken: null,
          expiresAt: null,
          revision: 1,
        }),
        clearSessionIfCurrent: async () => true,
      },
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
      timedOut
        ? error.status === 0 && error.code === "REQUEST_TIMEOUT"
        : error.name === "AbortError"
    );
    assert.equal(h.cleared(), true);
  });
}

const refreshA = "a".repeat(43);
const refreshB = "b".repeat(43);
const reply = (status, body) => ({
  ok: status >= 200 && status < 300,
  status,
  text: async () => (body === undefined ? "" : JSON.stringify(body)),
});
function deferred() {
  let resolve, reject;
  const promise = new Promise((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}
async function mobileHarness(fetch, platform = "ios") {
  const calls = [];
  const load = createLoader(
    { "react-native": { Platform: { OS: platform } } },
    {
      process: { env: { EXPO_PUBLIC_API_BASE_URL: "https://api.example.com" } },
      fetch: async (url, options) => {
        calls.push({ url, ...options });
        if (/\/auth\/user\/(refresh|logout)$/.test(url)) {
          const operation = authContract.paths[new URL(url).pathname].post;
          assert.deepEqual(operation.security, []);
          assert.equal(options.headers.Authorization, undefined);
          assert.match(
            JSON.parse(options.body).refreshToken,
            new RegExp(
              `^${authContract.components.schemas.RefreshTokenRequest.properties.refreshToken.pattern}$`
            )
          );
        }
        return fetch(url, options);
      },
    }
  );
  const session = load("src/services/session.js");
  await session.saveSession({ accessToken: "original", refreshToken: refreshA, expiresIn: 3600 });
  return { ...load("src/services/api/api.js"), session, calls, load };
}

test("a refreshed binary response is released if another account logs in during delivery", async () => {
  let closed = false;
  const h = await mobileHarness(async (url, options) => {
    if (url.endsWith("/refresh"))
      return reply(200, { accessToken: "rotated", refreshToken: refreshB, expiresIn: 3600 });
    if (options.headers.Authorization === "Bearer original")
      return Response.json({}, { status: 401 });
    return {
      status: 200,
      blob: async () => {
        await h.session.saveSession({ accessToken: "other" });
        return {
          close: () => {
            closed = true;
          },
        };
      },
    };
  });
  await assert.rejects(
    h.request("/photo", undefined, { responseType: "blob" }),
    error => error.code === "SESSION_CHANGED"
  );
  assert.equal(closed, true);
  assert.equal((await h.session.getSession()).accessToken, "other");
});

test("concurrent_401_refreshes_once_and_retries_with_rotated_access", async () => {
  const started = deferred(),
    refreshing = deferred();
  const h = await mobileHarness(async (url, options) => {
    if (url.endsWith("/refresh")) {
      started.resolve();
      return refreshing.promise;
    }
    return options.headers.Authorization === "Bearer original"
      ? reply(401, {})
      : reply(200, { value: "ok" });
  });
  const pending = Promise.all([h.request("/one", "original"), h.request("/two", "original")]);
  await started.promise;
  refreshing.resolve(
    reply(200, { accessToken: "rotated", refreshToken: refreshB, expiresIn: 3600 })
  );
  assert.equal((await pending).length, 2);
  assert.equal(h.calls.filter(call => call.url.endsWith("/refresh")).length, 1);
  assert.equal(h.calls.filter(call => call.headers.Authorization === "Bearer rotated").length, 2);
  assert.equal((await h.session.getSession()).refreshToken, refreshB);
  await h.session.clearSession();
});

test("expired_mobile_token_is_refreshed_before_protected_request", async () => {
  const h = await mobileHarness(async url =>
    url.endsWith("/refresh")
      ? reply(200, { accessToken: "rotated", refreshToken: refreshB, expiresIn: 3600 })
      : reply(200, {})
  );
  await h.session.saveSession({
    accessToken: "original",
    refreshToken: refreshA,
    expiresIn: 0.001,
  });
  await new Promise(resolve => setTimeout(resolve, 5));
  await h.request("/protected", "original");
  assert.ok(h.calls[0].url.endsWith("/refresh"));
  assert.equal(h.calls[1].headers.Authorization, "Bearer rotated");
  await h.session.clearSession();
});

test("old_refresh_cannot_replace_new_login_or_send_new_accounts_token", async () => {
  const started = deferred(),
    refreshing = deferred();
  const h = await mobileHarness(async url => {
    if (url.endsWith("/refresh")) {
      started.resolve();
      return refreshing.promise;
    }
    return reply(401, {});
  });
  const pending = h.request("/protected", "original");
  const rejected = assert.rejects(pending, error => error.code === "SESSION_CHANGED");
  await started.promise;
  await h.session.saveSession({ accessToken: "account-b", refreshToken: "c".repeat(43) });
  refreshing.resolve(
    reply(200, { accessToken: "late-a", refreshToken: refreshB, expiresIn: 3600 })
  );
  await rejected;
  assert.equal((await h.session.getSession()).accessToken, "account-b");
  assert.ok(h.calls.every(call => call.headers.Authorization !== "Bearer account-b"));
  await h.session.clearSession();
});

test("retry_is_once_and_second_401_ends_only_that_session", async () => {
  const h = await mobileHarness(async url =>
    url.endsWith("/refresh")
      ? reply(200, { accessToken: "rotated", refreshToken: refreshB, expiresIn: 3600 })
      : reply(401, {})
  );
  await assert.rejects(
    () => h.request("/protected"),
    error => error.status === 401
  );
  assert.equal(h.calls.length, 3);
  assert.equal(await h.session.getSession(), null);
});

for (const [platform, networkError] of [
  ["android", new Error("fetch failed: TLS handshake failed")],
  ["ios", new TypeError("Network request failed")],
]) {
  test(`offline refresh preserves the session and can be retried on ${platform}`, async () => {
    let offline = true;
    const h = await mobileHarness(async (url, options) => {
      if (url.endsWith("/refresh")) {
        if (offline) throw networkError;
        return reply(200, { accessToken: "rotated", refreshToken: refreshB, expiresIn: 3600 });
      }
      return options.headers.Authorization === "Bearer original" ? reply(401, {}) : reply(200, {});
    }, platform);
    await assert.rejects(
      () => h.request("/protected"),
      error => error.status === 0 && error.code === "NETWORK_ERROR"
    );
    assert.equal((await h.session.getSession()).refreshToken, refreshA);
    offline = false;
    await h.request("/protected");
    assert.equal(h.calls.filter(call => call.url.endsWith("/refresh")).length, 2);
    await h.session.clearSession();
  });
}

for (const status of [401, 403]) {
  test(`refresh rejection ${status} distinguishes invalid session from denied permission`, async () => {
    const h = await mobileHarness(async url =>
      url.endsWith("/refresh") ? reply(status, {}) : reply(401, {})
    );
    await assert.rejects(
      () => h.request("/protected"),
      error => error.status === status
    );
    assert.equal(Boolean(await h.session.getSession()), status !== 401);
    await h.session.clearSession();
  });
}

test("logout_waits_for_rotation_and_sends_real_refresh_without_bearer", async () => {
  const started = deferred(),
    refreshing = deferred();
  const h = await mobileHarness(async (url, options) => {
    if (url.endsWith("/refresh")) {
      started.resolve();
      return refreshing.promise;
    }
    if (url.endsWith("/logout")) return reply(200);
    return options.headers.Authorization === "Bearer original" ? reply(401, {}) : reply(200, {});
  });
  const pending = h.request("/protected").catch(error => error);
  await started.promise;
  const leaving = h.logoutCurrentSession();
  await new Promise(resolve => setImmediate(resolve));
  await assert.rejects(
    () => h.request("/another"),
    error => error.code === "SESSION_CHANGED"
  );
  refreshing.resolve(
    reply(200, { accessToken: "rotated", refreshToken: refreshB, expiresIn: 3600 })
  );
  const result = await leaving;
  await pending;
  const logout = h.calls.find(call => call.url.endsWith("/logout"));
  assert.equal(logout.headers.Authorization, undefined);
  assert.equal(JSON.parse(logout.body).refreshToken, refreshB);
  assert.equal(result.remoteConfirmed, true);
  assert.equal(await h.session.getSession(), null);
});

test("logout_failure_clears_locally_but_cannot_clear_new_login", async () => {
  const started = deferred(),
    ending = deferred();
  const h = await mobileHarness(async url => {
    assert.ok(url.endsWith("/logout"));
    started.resolve();
    return ending.promise;
  });
  const leaving = h.logoutCurrentSession();
  await started.promise;
  await h.session.saveSession({ accessToken: "account-b", refreshToken: refreshB });
  ending.reject(new TypeError("Network failure"));
  const result = await leaving;
  assert.equal(result.remoteConfirmed, false);
  assert.equal(result.localCleared, false);
  assert.equal((await h.session.getSession()).accessToken, "account-b");
  await h.session.clearSession();
});

test("web_does_not_auto_refresh_but_current_tab_can_revoke_refresh_token", async () => {
  const h = await mobileHarness(async url => reply(url.endsWith("/logout") ? 200 : 403, {}), "web");
  await h.logoutCurrentSession();
  assert.equal(h.calls.length, 1);
  assert.ok(h.calls[0].url.endsWith("/logout"));
  assert.equal(JSON.parse(h.calls[0].body).refreshToken, refreshA);
});

test("late_401_cannot_refresh_or_clear_a_new_login", async () => {
  const started = deferred(),
    response = deferred();
  const h = await mobileHarness(async () => {
    started.resolve();
    return response.promise;
  });
  const pending = h.request("/protected", "original");
  const rejected = assert.rejects(pending, error => error.code === "SESSION_CHANGED");
  await started.promise;
  await h.session.saveSession({ accessToken: "account-b", refreshToken: refreshB });
  response.resolve(reply(401, {}));
  await rejected;
  assert.equal(h.calls.length, 1);
  assert.equal((await h.session.getSession()).accessToken, "account-b");
  await h.session.clearSession();
});

test("cancelled_request_does_not_cancel_another_requests_shared_refresh", async () => {
  const started = deferred(),
    refreshing = deferred();
  const h = await mobileHarness(async (url, options) => {
    if (url.endsWith("/refresh")) {
      started.resolve();
      return refreshing.promise;
    }
    if (options.signal.aborted) throw Object.assign(new Error("Aborted"), { name: "AbortError" });
    return options.headers.Authorization === "Bearer original" ? reply(401, {}) : reply(200, {});
  });
  const controller = new AbortController();
  const aborted = h.request("/one", undefined, { signal: controller.signal });
  const rejected = assert.rejects(aborted, error => error.name === "AbortError");
  const other = h.request("/two");
  await started.promise;
  controller.abort();
  refreshing.resolve(
    reply(200, { accessToken: "rotated", refreshToken: refreshB, expiresIn: 3600 })
  );
  await Promise.all([rejected, other]);
  assert.equal(h.calls.filter(call => call.url.endsWith("/refresh")).length, 1);
  await h.session.clearSession();
});

for (const platform of ["ios", "android", "web"]) {
  test(`access-only logout revokes just the restored session without waiting locally (${platform})`, async () => {
    const pending = deferred();
    const h = await mobileHarness(async () => pending.promise, platform);
    await h.session.saveSession({ accessToken: "restored" });
    const ending = h.logoutCurrentSession();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(await h.session.getSession(), null);
    assert.equal(h.calls.length, 1);
    const call = h.calls[0];
    assert.equal(new URL(call.url).pathname, "/auth/user/logout/current");
    assert.equal(call.method, "POST");
    assert.equal(call.headers.Authorization, "Bearer restored");
    assert.ok(call.body == null);
    pending.resolve(reply(204));
    const result = await ending;
    assert.equal(result.remoteConfirmed, true);
    assert.equal(result.localCleared, true);
  });
}

for (const status of [401, 503, "offline"]) {
  test(`late access-only logout failure preserves the next login (${status})`, async () => {
    const pending = deferred();
    const h = await mobileHarness(async () => pending.promise);
    await h.session.saveSession({ accessToken: "restored" });
    const ending = h.logoutCurrentSession();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(await h.session.getSession(), null);
    await h.session.saveSession({ accessToken: "next", refreshToken: refreshB });
    if (status === "offline") pending.reject(new TypeError("network failure"));
    else pending.resolve(reply(status, {}));
    const result = await ending;
    assert.equal(result.remoteConfirmed, false);
    assert.equal(result.localCleared, true);
    assert.equal(h.calls.length, 1);
    assert.equal(h.calls[0].headers.Authorization, "Bearer restored");
    assert.equal((await h.session.getSession()).accessToken, "next");
    assert.ok(!(await h.session.getPendingSessionLogouts()).includes("restored"));
  });
}

test("a logout dialog for the previous login cannot revoke a newly restored session", async () => {
  const h = await mobileHarness(async () => reply(204));
  const previous = await h.session.getSession();
  await h.session.saveSession({ accessToken: "other" });
  const result = await h.logoutCurrentSession(previous.identityRevision);
  assert.equal(result.localCleared, false);
  assert.equal(result.remoteConfirmed, false);
  assert.equal(h.calls.length, 0);
  assert.equal((await h.session.getSession()).accessToken, "other");
});

test("overlapping logout requests share only the same login's revocation", async () => {
  const pending = deferred();
  const h = await mobileHarness(async (_url, options) =>
    JSON.parse(options.body).refreshToken === refreshA ? pending.promise : reply(204)
  );
  const first = h.logoutCurrentSession();
  const second = h.logoutCurrentSession();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(h.calls.length, 1);
  await h.session.saveSession({ accessToken: "next", refreshToken: refreshB });
  const next = await h.logoutCurrentSession();
  assert.equal(next.remoteConfirmed, true);
  assert.equal(next.localCleared, true);
  pending.resolve(reply(204));
  assert.equal((await first).localCleared, false);
  assert.equal((await second).remoteConfirmed, true);
  assert.deepEqual(
    h.calls.map(call => JSON.parse(call.body).refreshToken),
    [refreshA, refreshB]
  );
  assert.equal(await h.session.getSession(), null);
});

test("same_account_rotation_does_not_turn_an_inflight_successful_patch_into_failure", async () => {
  const started = deferred(),
    successfulPatch = deferred();
  const h = await mobileHarness(async (url, options) => {
    if (url.endsWith("/refresh"))
      return reply(200, { accessToken: "rotated", refreshToken: refreshB, expiresIn: 3600 });
    if (url.endsWith("/profile")) {
      started.resolve();
      return successfulPatch.promise;
    }
    return options.headers.Authorization === "Bearer original" ? reply(401, {}) : reply(200, {});
  });
  const pending = h.request("/profile", "original", {
    method: "PATCH",
    body: { nickname: "새별명" },
  });
  await started.promise;
  await h.request("/other", "original");
  successfulPatch.resolve(reply(200, { nickname: "새별명" }));
  assert.equal((await pending).nickname, "새별명");
  await h.session.clearSession();
});

test("mounted_callers_old_token_follows_only_rotations_of_the_same_login", async () => {
  const h = await mobileHarness(async (url, options) => {
    if (url.endsWith("/refresh"))
      return reply(200, { accessToken: "rotated", refreshToken: refreshB, expiresIn: 3600 });
    return options.headers.Authorization === "Bearer original" ? reply(401, {}) : reply(200, {});
  });
  await h.request("/first", "original");
  await h.request("/second", "original");
  assert.equal(h.calls.at(-1).headers.Authorization, "Bearer rotated");
  await h.session.saveSession({ accessToken: "account-b", refreshToken: "c".repeat(43) });
  const callsBefore = h.calls.length;
  await assert.rejects(
    () => h.request("/third", "original"),
    error => error.status === 401
  );
  assert.equal(h.calls.length, callsBefore);
  await h.session.clearSession();
});

for (const code of ["INVALID_CREDENTIALS", "INVALID_GOOGLE_TOKEN"]) {
  test(`Google linking ${code} is a business error and preserves the authenticated session`, async () => {
    const h = await mobileHarness(async () => reply(401, { code, message: "연결 인증 실패" }));
    await assert.rejects(
      h.request("/api/users/me/social/google", "original", {
        method: "POST",
        body: { currentPassword: "wrong", googleIdToken: "google-token" },
      }),
      error => error.status === 401 && error.data.code === code
    );
    assert.equal(h.calls.length, 1, "No token refresh or retry of a credential failure");
    assert.equal((await h.session.getSession()).accessToken, "original");
    await h.session.clearSession();
  });
}

for (const code of ["INVALID_CREDENTIALS", "INVALID_GOOGLE_TOKEN"]) {
  test(`Google linking ${code} after token refresh preserves the rotated session`, async () => {
    const h = await mobileHarness(async (url, options) => {
      if (url.endsWith("/refresh"))
        return reply(200, { accessToken: "rotated", refreshToken: refreshB, expiresIn: 3600 });
      return options.headers.Authorization === "Bearer original"
        ? reply(401, { code: "UNAUTHORIZED" })
        : reply(401, { code, message: "연결 인증 실패" });
    });
    await assert.rejects(
      h.request("/api/users/me/social/google", "original", {
        method: "POST",
        body: { currentPassword: "wrong", googleIdToken: "token" },
      }),
      error => error.data.code === code
    );
    assert.equal(h.calls.length, 3);
    assert.equal((await h.session.getSession()).accessToken, "rotated");
    await h.session.clearSession();
  });
}

test("push registration requiring a newer login leaves the active session intact", async () => {
  const h = await mobileHarness(async () => reply(401, { code: "PUSH_LOGIN_REQUIRED" }));
  await assert.rejects(
    h.request("/api/push/devices/id", "original", { method: "PUT" }),
    error => error.data.code === "PUSH_LOGIN_REQUIRED"
  );
  assert.equal(h.calls.length, 1);
  assert.equal((await h.session.getSession()).accessToken, "original");
  await h.session.clearSession();
});

test("a new mobile login survives failed revocation and retries only the previous session", async () => {
  const revocation = deferred();
  const started = deferred();
  let logoutAttempts = 0;
  const h = await mobileHarness(async (url, options) => {
    if (url.endsWith("/login"))
      return reply(200, { accessToken: "account-b", refreshToken: refreshB, expiresIn: 3600 });
    assert.ok(url.endsWith("/logout"));
    assert.equal(JSON.parse(options.body).refreshToken, refreshA);
    logoutAttempts += 1;
    if (logoutAttempts === 1) {
      started.resolve();
      return revocation.promise;
    }
    return reply(204);
  });
  const auth = h.load("src/services/api/auth/auth.js");
  assert.equal(await auth.login("a@example.com", "test-password"), "account-b");
  await started.promise;
  assert.equal((await h.session.getSession()).accessToken, "account-b");
  const attempt = h.retryPreviousSessionLogouts();
  revocation.resolve(reply(503));
  await attempt;
  assert.deepEqual(Array.from(await h.session.getPendingSessionLogouts()), [refreshA]);
  await h.retryPreviousSessionLogouts();
  assert.equal(logoutAttempts, 2);
  assert.equal((await h.session.getSession()).refreshToken, refreshB);
  assert.equal((await h.session.getPendingSessionLogouts()).length, 0);
  await h.session.clearSession();
});

for (const method of ["login", "googleLogin"]) {
  test(`${method} cannot replace a session after leaving the login screen`, async () => {
    const started = deferred();
    const response = deferred();
    const controller = new AbortController();
    const h = await mobileHarness(async () => {
      started.resolve();
      return response.promise;
    });
    const auth = h.load("src/services/api/auth/auth.js");
    const pending =
      method === "login"
        ? auth.login("a@example.com", "test-password", controller.signal)
        : auth.googleLogin("google-id-token", controller.signal);
    await started.promise;
    controller.abort();
    response.resolve(reply(200, { accessToken: "late", refreshToken: refreshB, expiresIn: 3600 }));
    assert.equal(await pending, null);
    assert.equal((await h.session.getSession()).accessToken, "original");
    assert.equal(h.calls[0].signal.aborted, true);
    await h.session.clearSession();
  });
}
