const { test } = require("node:test");
const assert = require("node:assert/strict");
const createLoader = require("./helpers/load-module.cjs");

async function harness() {
  let now = 1000,
    response,
    fail;
  const calls = [];
  const listeners = new Set();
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
      "react-native": { Platform: { OS: "ios" }, AppState },
      "./http": {
        ApiError: class extends Error {
          constructor(message, status) {
            super(message);
            this.status = status;
          }
        },
        sendRequest: async (path, token, options) => {
          calls.push({ path, token, page: options.query?.page });
          if (fail) throw fail;
          if (response) return response;
          return path === "/lost/items"
            ? [
                {
                  id: calls.length,
                  type: "LOST",
                  title: "지갑",
                  categoryId: 9,
                  status: "SEARCHING",
                },
              ]
            : [{ id: calls.length, title: "심부름", price: 10 }];
        },
      },
    },
    { globalThis: { performance: { now: () => now } } }
  );
  const session = load("src/services/session.js");
  await session.saveSession({ accessToken: "first" });
  const { request } = load("src/services/api/api.js");
  const { listLostItems } = load("src/services/api/lostFound/lostFoundApi.js");
  const { listErrands } = load("src/services/api/errand/errandApi.js");
  return {
    session,
    request,
    calls,
    listeners,
    state(value) {
      AppState.currentState = value;
      for (const handler of listeners) handler(value);
    },
    listErrands,
    listLostItems,
    lost: (options = {}) => listLostItems(undefined, undefined, { reuse: true, ...options }),
    errands: (options = {}) => listErrands({ reuse: true, ...options }),
    advance: ms => {
      now += ms;
    },
    respond: value => {
      response = value;
    },
    reject: status => {
      fail = status && Object.assign(new Error("read failure"), { status });
    },
  };
}

test("home and explore reuse only recent default first pages, never searches or later pages", async () => {
  const h = await harness();
  const lost = await h.lost({ preview: true });
  const errands = await h.errands();
  h.advance(2999);
  assert.equal((await h.lost())[0].id, lost[0].id);
  assert.equal((await h.errands()).content[0].id, errands.content[0].id);
  assert.equal(h.calls.length, 2);
  h.advance(1);
  await h.lost();
  await h.errands();
  assert.equal(h.calls.length, 4);
  for (const query of [{ page: 1 }, { keyword: "다른 글" }, { categoryId: 2 }, { size: 100 }]) {
    await h.errands(query);
    await h.errands(query);
  }
  assert.equal(h.calls.length, 12);
});

test("forced refresh, writes, access denial and a new login discard previous pages", async () => {
  const h = await harness();
  const read = async () => (await h.lost())[0].id;
  const first = await read();
  assert.equal(await read(), first);
  const forced = await h.lost({ reuse: false });
  assert.notEqual(forced[0].id, first);
  assert.equal(await read(), forced[0].id);
  await h.request("/lost/items/1", "first", { method: "DELETE" });
  const second = await read();
  assert.notEqual(second, forced[0].id);
  await h.request("/api/users/me/blocks/7", "first", { method: "POST" });
  const third = await read();
  assert.notEqual(third, second);
  h.reject(403);
  await assert.rejects(h.request("/lost/items/1", "first"));
  h.reject(null);
  const fourth = await read();
  assert.notEqual(fourth, third);
  await h.session.saveSession({ accessToken: "second" });
  assert.notEqual(await read(), fourth);
  assert.equal(h.calls.at(-1).token, "second");
  await h.session.clearSession();
  await assert.rejects(read, { status: 401 });
  assert.equal(h.listeners.size, 0);
});

test("background, clock rollback and oversized results never keep a page", async () => {
  const h = await harness();
  await h.lost();
  await h.errands();
  assert.equal(h.listeners.size, 1);
  h.state("background");
  assert.equal(h.listeners.size, 0);
  await h.lost();
  h.state("active");
  await h.lost();
  h.advance(-500);
  await h.lost();
  assert.equal(h.calls.length, 5);
  h.respond(Array.from({ length: 21 }, (_, i) => ({ id: i + 1, title: "심부름", price: i })));
  await h.errands();
  await h.errands();
  assert.equal(h.calls.length, 7);
});

test("a token change or abort during a read cannot warm a later account's page", async () => {
  const h = await harness();
  for (const changeAccount of [true, false]) {
    let resolve;
    h.respond(
      new Promise(done => {
        resolve = done;
      })
    );
    const controller = new AbortController();
    const pending = h.listLostItems(undefined, controller.signal, { reuse: false });
    await new Promise(done => setImmediate(done));
    if (changeAccount) await h.session.saveSession({ accessToken: "second" });
    else controller.abort();
    resolve([{ id: 999, type: "LOST", title: "과거", categoryId: 9 }]);
    if (changeAccount) await assert.rejects(pending, { code: "SESSION_CHANGED" });
    else await assert.rejects(pending, /취소/);
    h.respond(null);
    assert.notEqual((await h.lost())[0].id, "999");
  }
  assert.equal(h.calls.length, 4);
});

test("malformed, aborted and superseded responses cannot populate a recent page", async () => {
  const h = await harness();
  h.respond([{ bad: true }]);
  await assert.rejects(h.lost());
  h.respond(null);
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(h.listLostItems(undefined, controller.signal, { reuse: true }));
  let resolve;
  h.respond(
    new Promise(done => {
      resolve = done;
    })
  );
  const late = h.lost();
  await new Promise(done => setImmediate(done));
  h.respond(null);
  const fresh = await h.lost({ reuse: false });
  resolve([{ id: 999, type: "LOST", title: "과거", categoryId: 9 }]);
  await late;
  assert.equal((await h.lost())[0].id, fresh[0].id);
  assert.equal(h.calls.length, 3);
});
