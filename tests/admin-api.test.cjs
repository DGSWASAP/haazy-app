const { test } = require("node:test");
const assert = require("node:assert/strict");
const createLoader = require("./helpers/load-module.cjs");
const contract = require("./fixtures/contracts/admin.openapi.json");
const user = {
  id: 2,
  email: "member+test@example.com",
  name: "회원",
  nickname: "별명",
  grade: "BRONZE",
  createdAt: "2026-11-01T00:00:00Z",
};
function harness() {
  const calls = [];
  let response = user,
    failure;
  const load = createLoader({
    "../api": {
      request: async (path, token, options = {}) => {
        calls.push({ path, token, method: "GET", ...options });
        if (failure) throw failure;
        return response;
      },
    },
  });
  return {
    api: load("src/services/api/admin/adminApi.js"),
    calls,
    reply: value => (response = value),
    fail: error => (failure = error),
  };
}
test("four admin operations match the deployed contract and encode email paths", async () => {
  const h = harness();
  const signal = new AbortController().signal;
  await h.api.getUser(user.email, "admin-token", signal);
  await h.api.createUser(
    { ...user, password: "Password1!", permissions: ["ADMIN"] },
    "admin-token"
  );
  await h.api.updateUser(
    user.email,
    { nickname: "새별명", grade: "GOLD", email: "other@example.com" },
    "admin-token"
  );
  h.reply(null);
  await h.api.deleteUser(user.email, "admin-token");
  assert.equal(h.calls[0].signal, signal);
  assert.ok(h.calls.every(call => call.token === "admin-token"));
  const expected = Object.entries(contract.paths).flatMap(([path, methods]) =>
    Object.keys(methods).map(
      method => `${method.toUpperCase()} ${path.replace("{email}", "member%2Btest%40example.com")}`
    )
  );
  assert.deepEqual(h.calls.map(call => `${call.method} ${call.path}`).sort(), expected.sort());
  assert.deepEqual(
    Object.keys(h.calls[1].body).sort(),
    ["email", "password", "name", "nickname", "grade"].sort()
  );
  assert.equal(h.calls[2].body.email, undefined);
});
test("server authorization and deletion conflict codes reach the screen intact", async () => {
  const h = harness();
  for (const status of [401, 403, 404, 409]) {
    const failure = Object.assign(new Error("서버 거절"), {
      status,
      data: { code: "USER_HAS_RESERVED_POINTS" },
    });
    h.fail(failure);
    await assert.rejects(
      () => h.api.deleteUser(user.email, "token"),
      error => error === failure
    );
    await assert.rejects(
      () => h.api.getUser(user.email, "token"),
      error => error === failure
    );
  }
});

test("admin search and real charge bind the selected large user ID and the same request ID", async () => {
  const h = harness();
  const signal = new AbortController().signal;
  const userId = "9007199254740993";
  const requestId = "00000000-0000-4000-8000-000000000001";
  h.reply([{ ...user, id: userId }]);
  const [recipient] = await h.api.searchUsers(" MEMBER+ ", "admin-token", signal);
  assert.deepEqual({ ...recipient }, { id: userId, email: user.email, name: user.name });
  assert.equal(h.calls[0].path, "/auth/admin/users");
  assert.deepEqual({ ...h.calls[0].query }, { email: "MEMBER+" });
  assert.equal(h.calls[0].signal, signal);

  h.reply(null);
  await h.api.chargeUserPoints(recipient.id, { amount: 500, requestId }, "admin-token", signal);
  assert.deepEqual(
    { ...h.calls[1], body: { ...h.calls[1].body } },
    {
      path: `/auth/admin/users/${userId}/points`,
      token: "admin-token",
      method: "POST",
      body: { amount: 500, requestId },
      signal,
    }
  );
});

test("missing or different user responses cannot be reported as successful lookup or mutation", async () => {
  const h = harness();
  for (const value of [
    null,
    {},
    { ...user, id: 0 },
    { ...user, grade: "OWNER" },
    { ...user, email: "other@example.com" },
  ]) {
    h.reply(value);
    await assert.rejects(() => h.api.getUser(user.email, "token"));
    await assert.rejects(() => h.api.createUser({ ...user, password: "Password1!" }, "token"));
    await assert.rejects(() => h.api.updateUser(user.email, { nickname: "별명" }, "token"));
  }
});
