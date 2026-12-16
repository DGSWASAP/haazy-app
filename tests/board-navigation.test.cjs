const { test } = require("node:test");
const assert = require("node:assert/strict");
const createLoader = require("./helpers/load-module.cjs");

const tick = () => new Promise(resolve => setImmediate(resolve));
const id = "9223372036854775807";
const errand = { id, title: "선택한 심부름", price: 10 };
const lost = { id, title: "선택한 분실물", type: "LOST", categoryId: 3 };

async function fixture() {
  const calls = [];
  const listeners = new Set();
  const timers = new Set();
  const routes = [];
  const AppState = {
    currentState: "active",
    addEventListener(event, handler) {
      assert.equal(event, "change");
      listeners.add(handler);
      return { remove: () => listeners.delete(handler) };
    },
  };
  const load = createLoader(
    {
      "react-native": { AppState, Platform: { OS: "android" } },
      "../api": {
        request: (path, token, options) =>
          new Promise((resolve, reject) => {
            calls.push({ path, token, ...options, resolve, reject });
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
  await session.saveSession({ accessToken: "one" });
  const { ROUTES } = load("src/routes/routes.js");
  const { openBoardDetail, takeBoardDetail } = load("src/services/boardNavigation.js");
  const router = { push: route => routes.push(route) };
  const controller = new AbortController();
  const open = (board, key = id, revision = 1) => openBoardDetail(router, board, key, revision);
  const take = (board, key = id) =>
    takeBoardDetail(
      board === "lost" ? ROUTES.LOST_FOUND_DETAIL : ROUTES.ERRAND_DETAIL,
      key,
      controller.signal
    );
  return { open, take, routes, calls, AppState, session, listeners, timers, controller, ROUTES };
}

for (const [board, row, path] of [
  ["errand", errand, "/api/errands/"],
  ["lost", lost, "/lost/items/"],
]) {
  test(
    board + " starts on tap and can only be consumed once by that board and exact id",
    async () => {
      const f = await fixture();
      assert.equal(f.calls.length, 0);
      f.open(board);
      assert.equal(f.routes[0].params.id, id);
      assert.equal(
        f.routes[0].pathname,
        board === "lost" ? f.ROUTES.LOST_FOUND_DETAIL : f.ROUTES.ERRAND_DETAIL
      );
      await tick();
      assert.equal(f.calls[0].path, path + id);
      assert.equal(f.calls[0].token, "one");
      assert.equal(f.take(board === "lost" ? "errand" : "lost"), undefined);
      assert.equal(f.take(board, "8"), undefined);
      f.calls[0].resolve(row);
      await tick();
      assert.equal((await f.take(board)).value.title, row.title);
      assert.equal(f.take(board), undefined);
      assert.equal(f.calls.length, 1);
      assert.equal(f.listeners.size + f.timers.size, 0);
    }
  );

  test(
    board + " rejects the wrong record and surfaces the original failure without replay",
    async () => {
      const f = await fixture();
      f.open(board);
      await tick();
      f.calls[0].resolve({ ...row, id: "19" });
      await assert.rejects(f.take(board), /다른/);
      f.open(board);
      await tick();
      f.calls[1].reject(Object.assign(new Error("조회 권한이 없습니다."), { status: 403 }));
      await tick();
      await assert.rejects(f.take(board), { status: 403 });
      assert.equal(f.take(board), undefined);
      assert.equal(f.calls.length, 2);
      assert.equal(f.listeners.size + f.timers.size, 0);
    }
  );
}

test("a new destination, timeout or background cancels unclaimed detail reads", async () => {
  const f = await fixture();
  f.open("errand");
  await tick();
  f.open("lost");
  await tick();
  assert.equal(f.calls[0].signal.aborted, true);
  const [timer] = f.timers;
  assert.ok(timer.delay > 0 && timer.delay <= 1500);
  timer.fn();
  assert.equal(f.calls[1].signal.aborted, true);
  assert.equal(f.take("lost"), undefined);
  f.open("lost");
  await tick();
  f.AppState.currentState = "background";
  for (const listener of f.listeners) listener("background");
  f.open("errand");
  await tick();
  assert.equal(f.calls[2].signal.aborted, true);
  assert.equal(f.calls.length, 3);
  assert.equal(f.listeners.size + f.timers.size, 0);
});

test("screen blur cancels even a claimed request whose transport ignores the abort", async () => {
  const f = await fixture();
  f.open("errand");
  await tick();
  const reading = f.take("errand");
  assert.equal(f.timers.size, 0);
  f.controller.abort();
  f.calls[0].resolve(errand);
  await assert.rejects(reading, { name: "AbortError" });
  assert.equal(f.calls[0].signal.aborted, true);
  assert.equal(f.listeners.size, 0);
});

test("signing in again with the same token invalidates late and completed responses", async () => {
  for (const claimed of [false, true]) {
    const f = await fixture();
    f.open("lost");
    await tick();
    const reading = claimed ? f.take("lost") : undefined;
    if (!claimed) f.calls[0].resolve(lost);
    await f.session.saveSession({ accessToken: "one" });
    if (claimed) {
      f.calls[0].resolve(lost);
      await assert.rejects(reading, { code: "SESSION_CHANGED" });
    }
    assert.equal(f.calls[0].signal.aborted, true);
    assert.equal(f.take("lost"), undefined);
    assert.equal(f.listeners.size + f.timers.size, 0);
  }
});

test("refresh keeps the same session, while invalid ids, stale identities and guests skip preparation", async () => {
  const f = await fixture();
  f.open("errand", "../other");
  f.open("lost", id, 2);
  await tick();
  assert.equal(f.calls.length, 0);
  f.open("lost");
  await tick();
  const before = await f.session.getSession();
  await f.session.replaceSession(before.revision, { accessToken: "renewed" });
  f.calls[0].resolve(lost);
  const prepared = await f.take("lost");
  assert.equal(prepared.value.title, lost.title);
  assert.equal(prepared.accessToken, "renewed");
  await f.session.clearSession();
  f.open("errand");
  await tick();
  assert.equal(f.calls.length, 1);
  assert.equal(f.listeners.size + f.timers.size, 0);
});
