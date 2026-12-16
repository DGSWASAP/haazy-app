const test = require("node:test");
const assert = require("node:assert/strict");
const createLoader = require("./helpers/load-module.cjs");

const room = { id: "15", name: "모임 대화" };
const page = {
  page: 0,
  size: 20,
  totalElements: 1,
  totalPages: 1,
  hasNext: false,
  content: [room],
};
const wait = () => new Promise(resolve => setImmediate(resolve));

async function fixture({ authenticated = true, active = true, configured = true } = {}) {
  const requests = [];
  const listeners = new Set();
  const timers = new Set();
  const AppState = {
    currentState: active ? "active" : "background",
    addEventListener(type, handler) {
      assert.equal(type, "change");
      listeners.add(handler);
      return { remove: () => listeners.delete(handler) };
    },
  };
  const load = createLoader(
    {
      "react-native": { AppState, Platform: { OS: "android" } },
      "../../../constants/api": { BASE_URL: configured ? "https://test.invalid" : "" },
      "../api": {
        request: (path, token, options) =>
          new Promise((resolve, reject) => {
            requests.push({ path, token, ...options, resolve, reject });
          }),
      },
    },
    {
      setTimeout(fn, delay) {
        const timer = { fn, delay };
        timers.add(timer);
        return timer;
      },
      clearTimeout: timer => timers.delete(timer),
    }
  );
  const session = load("src/services/session.js");
  if (authenticated) await session.saveSession({ accessToken: "member" });
  const api = load("src/services/api/chat/chatApi.js");
  const controller = new AbortController();
  const readList = (opts = {}) =>
    api.fetchConversationPage({
      opening: true,
      accessToken: "member",
      signal: controller.signal,
      ...opts,
    });
  const readRoom = (id = "15", token = "member") => api.getChatRoom(id, token, controller.signal);
  function background() {
    AppState.currentState = "background";
    for (const listener of listeners) listener("background");
  }
  return { api, readList, readRoom, session, requests, controller, listeners, timers, background };
}

test("the first chat tab read uses one request, while sharing, paging and refresh stay live", async () => {
  const f = await fixture();
  f.api.prepareChatNavigation();
  await wait();
  const [first] = f.requests;
  assert.equal(first.path, "/api/chat/rooms/my/page");
  assert.deepEqual({ ...first.query }, { page: 0, size: 20 });
  assert.equal(first.token, "member");
  const sharing = f.readList({ opening: false });
  const next = f.readList({ page: 1 });
  const resized = f.readList({ size: 10 });
  const opening = f.readList();
  await wait();
  assert.equal(f.requests.length, 4);
  first.resolve(page);
  f.requests[1].resolve(page);
  f.requests[2].resolve({ ...page, page: 1 });
  f.requests[3].resolve({ ...page, size: 10 });
  assert.equal((await opening).content[0].name, room.name);
  await Promise.all([sharing, next, resized]);
  assert.equal(f.listeners.size, 0);
  assert.equal(f.timers.size, 0);
  const later = f.readList();
  f.requests[4].resolve({ ...page, content: [] });
  assert.equal((await later).content.length, 0);
});

test("a selected room reuses only its own metadata and validates the server room id", async () => {
  const f = await fixture();
  f.api.prepareChatNavigation("15", 1);
  await wait();
  const [first] = f.requests;
  assert.equal(first.path, "/api/chat/rooms/15");
  first.resolve({ ...room, id: "16" });
  await assert.rejects(f.readRoom(), /다른 채팅방/);
  assert.equal(f.requests.length, 1);
  const retry = f.readRoom();
  f.requests[1].resolve(room);
  assert.equal((await retry).id, "15");
  assert.equal(f.listeners.size, 0);
});

test("a navigation failure reaches the existing retry UI without a hidden repeat request", async () => {
  const f = await fixture();
  f.api.prepareChatNavigation();
  await wait();
  f.requests[0].reject(Object.assign(new Error("잠시 후 다시 시도해주세요."), { status: 503 }));
  await wait();
  await assert.rejects(f.readList(), { status: 503 });
  assert.equal(f.requests.length, 1);
  const retry = f.readList();
  f.requests[1].resolve(page);
  await retry;
});

test("aborting navigation, switching destination or expiring a pending view drops that response", async () => {
  const f = await fixture();
  f.api.prepareChatNavigation();
  await wait();
  f.api.prepareChatNavigation("15", 1);
  await wait();
  assert.equal(f.requests[0].signal.aborted, true);
  f.api.cancelChatNavigation();
  assert.equal(f.requests[1].signal.aborted, true);
  assert.equal(f.listeners.size, 0);
  f.api.prepareChatNavigation();
  await wait();
  const [ttl] = f.timers;
  assert.ok(ttl.delay > 0 && ttl.delay <= 2000);
  ttl.fn();
  assert.equal(f.requests[2].signal.aborted, true);
  const fresh = f.readList();
  f.requests[3].resolve(page);
  await fresh;
  assert.equal(f.listeners.size, 0);
});

test("an obsolete page or room is discarded on background, even if transport ignores abort", async () => {
  const f = await fixture();
  f.api.prepareChatNavigation();
  await wait();
  f.background();
  assert.equal(f.requests[0].signal.aborted, true);
  f.api.prepareChatNavigation("15", 1);
  await wait();
  assert.equal(f.requests.length, 1);
  assert.equal(f.listeners.size, 0);
  const g = await fixture();
  g.api.prepareChatNavigation("15", 1);
  const claimed = g.readRoom();
  await wait();
  g.controller.abort();
  assert.equal(g.requests[0].signal.aborted, true);
  g.requests[0].resolve(room);
  await assert.rejects(claimed, { name: "AbortError" });
  assert.equal(g.listeners.size, 0);
});

test("a new login with the same token cannot receive a completed or a late response", async () => {
  for (const claimed of [false, true]) {
    const f = await fixture();
    f.api.prepareChatNavigation("15", 1);
    await wait();
    const [first] = f.requests;
    const reading = claimed ? f.readRoom() : null;
    if (!claimed) first.resolve(room);
    await f.session.saveSession({ accessToken: "member" });
    assert.equal(first.signal.aborted, true);
    if (claimed) {
      first.resolve(room);
      await assert.rejects(reading, { code: "SESSION_CHANGED" });
    } else {
      const newAccount = f.readRoom();
      f.requests[1].resolve({ ...room, name: "새 계정" });
      assert.equal((await newAccount).name, "새 계정");
    }
    assert.equal(f.listeners.size, 0);
  }
});

test("a refreshed session keeps its own read, while an unrelated caller never receives it", async () => {
  const f = await fixture();
  f.api.prepareChatNavigation("15", 1);
  await wait();
  const before = await f.session.getSession();
  await f.session.replaceSession(before.revision, { accessToken: "renewed" });
  f.requests[0].resolve(room);
  assert.equal((await f.readRoom("15", "renewed")).name, room.name);
  assert.equal(f.requests.length, 1);
  f.api.prepareChatNavigation("15", 1);
  await wait();
  f.requests[1].resolve(room);
  await assert.rejects(f.readRoom("15", "unrelated"), { code: "SESSION_CHANGED" });
});

test("no request is sent for a guest, a stale selected room, an invalid id or an inactive app", async () => {
  for (const options of [{ authenticated: false }, { active: false }, { configured: false }, {}]) {
    const f = await fixture(options);
    if (Object.keys(options).length) f.api.prepareChatNavigation();
    else f.api.prepareChatNavigation("15", 2);
    await wait();
    f.api.prepareChatNavigation("../other", 1);
    await wait();
    assert.equal(f.requests.length, 0);
    assert.equal(f.listeners.size, 0);
  }
});

test("a slow claimed request has no handoff timer and hides stale errors after sign-out", async () => {
  const f = await fixture();
  f.api.prepareChatNavigation();
  await wait();
  const activated = f.readList();
  assert.equal(f.timers.size, 0);
  await f.session.clearSession();
  f.requests[0].reject(Object.assign(new Error("이전 계정의 오류"), { status: 503 }));
  await assert.rejects(activated, { code: "SESSION_CHANGED" });
  assert.equal(f.listeners.size, 0);
});

test("only a matching room id can consume a prepared request, including 64-bit ids", async () => {
  const f = await fixture();
  const id = "9223372036854775807";
  f.api.prepareChatNavigation(id, 1);
  await wait();
  const other = f.readRoom("15");
  assert.equal(f.requests[1].path, "/api/chat/rooms/15");
  f.requests[1].resolve(room);
  assert.equal((await other).id, "15");
  const selected = f.readRoom(id);
  f.requests[0].resolve({ ...room, id });
  assert.equal((await selected).id, id);
  assert.equal(f.requests.length, 2);
  assert.equal(f.listeners.size, 0);
});
