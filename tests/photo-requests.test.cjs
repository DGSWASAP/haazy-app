const { test } = require("node:test");
const assert = require("node:assert/strict");
const createLoader = require("./helpers/load-module.cjs");

const path = "/api/errands/11/photos/5";
const tick = () => new Promise(resolve => setImmediate(resolve));
const photo = () => ({ bytes: Uint8Array.of(255, 216, 255), type: "image/jpeg", size: 3 });
const uri = "data:image/jpeg;base64,/9j/";

async function harness(platform = "ios") {
  const calls = [],
    urls = [],
    conversions = [];
  const load = createLoader(
    {
      "react-native": { Platform: { OS: platform } },
      "base64-js": {
        fromByteArray(bytes) {
          conversions.push(bytes.length);
          return Buffer.from(bytes).toString("base64");
        },
      },
      "./http": {
        ApiError: class extends Error {
          constructor(message, status) {
            super(message);
            this.status = status;
          }
        },
        sendRequest: (url, token, options) =>
          new Promise((resolve, reject) => {
            calls.push({ url, token, options, resolve, reject });
          }),
      },
    },
    {
      URL: {
        createObjectURL(value) {
          urls.push(value);
          return "blob:" + urls.length;
        },
      },
    }
  );
  const session = load("src/services/session.js");
  await session.saveSession({ accessToken: "first", expiresIn: 300 });
  const { request } = load("src/services/api/api.js");
  const { getErrandPhotoSource: read } = load("src/services/api/errand/errandApi.js");
  return { calls, urls, conversions, session, request, read };
}

test("carousel and preview share one download and one mobile encoding, never a completed result", async () => {
  const h = await harness();
  const first = h.read(path),
    second = h.read(path);
  await tick();
  assert.equal(h.calls.length, 1);
  h.calls[0].resolve(photo());
  assert.equal((await first).uri, uri);
  assert.equal((await second).uri, uri);
  assert.deepEqual(h.conversions, [3]);
  const reopened = h.read(path);
  await tick();
  assert.equal(h.calls.length, 2);
  h.calls[1].resolve(photo());
  assert.equal((await reopened).uri, uri);
  assert.deepEqual(h.conversions, [3, 3]);
});

test("web consumers receive independently revocable URLs for a shared response", async () => {
  const h = await harness("web");
  const a = h.read(path),
    b = h.read(path);
  await tick();
  assert.equal(h.calls.length, 1);
  const blob = new Blob(["jpeg"], { type: "image/jpeg" });
  h.calls[0].resolve(blob);
  assert.notEqual((await a).uri, (await b).uri);
  assert.deepEqual(h.urls, [blob, blob]);
});

test("cancelling one reader preserves the remaining reader and the last cancellation disconnects", async () => {
  const h = await harness();
  const a = new AbortController(),
    b = new AbortController();
  const one = h.read(path, a.signal),
    two = h.read(path, b.signal);
  await tick();
  assert.equal(h.calls.length, 1);
  a.abort();
  await assert.rejects(one, { name: "AbortError" });
  assert.equal(h.calls[0].options.signal.aborted, false);
  h.calls[0].resolve(photo());
  assert.equal((await two).uri, uri);
  const c = new AbortController(),
    d = new AbortController();
  const three = h.read(path, c.signal),
    four = h.read(path, d.signal);
  await tick();
  const cancelled = Promise.all([three, four].map(p => assert.rejects(p, { name: "AbortError" })));
  c.abort();
  d.abort();
  await cancelled;
  assert.equal(h.calls[1].options.signal.aborted, true);
  const retry = h.read(path);
  await tick();
  assert.equal(h.calls.length, 3);
  h.calls[1].reject(new Error("late abort"));
  await tick();
  const same = h.read(path);
  await tick();
  assert.equal(h.calls.length, 3);
  h.calls[2].resolve(photo());
  assert.equal((await retry).uri, (await same).uri);
  await assert.rejects(h.read(path, c.signal), { name: "AbortError" });
  assert.equal(h.calls.length, 3);
});

test("new logins cannot join previous reads, even with the same token", async () => {
  const h = await harness("web");
  const a = h.read(path),
    b = h.read(path);
  const rejected = Promise.all([a, b].map(p => assert.rejects(p, { code: "SESSION_CHANGED" })));
  await tick();
  await h.session.saveSession({ accessToken: "first", expiresIn: 300 });
  const after = h.read(path);
  await tick();
  assert.equal(h.calls.length, 2);
  assert.equal(h.calls[0].options.signal.aborted, true);
  h.calls[0].resolve(new Blob(["old"]));
  await rejected;
  const fresh = new Blob(["new"]);
  h.calls[1].resolve(fresh);
  assert.equal((await after).uri, "blob:1");
  assert.deepEqual(h.urls, [fresh]);
});

test("readers can share a refresh and the authorized retry after an expired token", async () => {
  const h = await harness();
  await h.session.saveSession({
    accessToken: "expired",
    refreshToken: "a".repeat(43),
    expiresIn: 300,
  });
  const one = h.read(path),
    two = h.read(path);
  await tick();
  assert.equal(h.calls.length, 1);
  h.calls[0].reject(Object.assign(new Error("expired"), { status: 401 }));
  await tick();
  assert.equal(h.calls.length, 2);
  assert.equal(h.calls[1].url, "/auth/user/refresh");
  h.calls[1].resolve({ accessToken: "next", refreshToken: "b".repeat(43), expiresIn: 300 });
  await tick();
  assert.equal(h.calls.length, 3);
  assert.equal(h.calls[2].token, "next");
  h.calls[2].resolve(photo());
  assert.equal((await one).uri, uri);
  assert.equal((await two).uri, uri);
  assert.deepEqual(h.conversions, [3]);
});

test("a token rotation keeps authorized readers but stops joining the old download", async () => {
  const h = await harness();
  const before = h.read(path);
  await tick();
  const current = await h.session.getSession();
  assert.ok(
    await h.session.replaceSession(current.revision, {
      accessToken: "second",
      refreshToken: "c".repeat(43),
      expiresIn: 300,
    })
  );
  const after = h.read(path);
  await tick();
  assert.deepEqual(
    h.calls.map(call => call.token),
    ["first", "second"]
  );
  assert.equal(h.calls[0].options.signal.aborted, false);
  h.calls[0].resolve(photo());
  h.calls[1].resolve(photo());
  assert.equal((await before).uri, uri);
  assert.equal((await after).uri, uri);
});

test("a write separates reads on either side of the mutation, including while it is pending", async () => {
  const h = await harness();
  const first = h.read(path);
  await tick();
  const write = h.request(path, undefined, { method: "DELETE" });
  await tick();
  const during = h.read(path);
  await tick();
  assert.equal(h.calls.length, 3);
  h.calls[1].resolve(null);
  await write;
  const last = h.read(path);
  await tick();
  assert.equal(h.calls.length, 4);
  for (const i of [0, 2, 3]) h.calls[i].resolve(photo());
  await Promise.all([first, during, last]);
});

test("only identical authenticated public board photo GETs share their transport", async () => {
  const h = await harness();
  const cases = [
    [path, { responseType: "bytes" }, 1],
    [path, { responseType: "blob" }, 1],
    ["/lost/items/11/photos/5", { responseType: "bytes" }, 1],
    ["/community/posts/11/photos/5", { responseType: "blob" }, 1],
    ["/api/admin/community/posts/11/photos/5", { responseType: "blob" }, 2],
    ["/api/chat/rooms/11/messages/5/photo", { responseType: "bytes" }, 2],
    [path, { responseType: "bytes", query: { size: 10 } }, 2],
    [path, { responseType: "blob", timeoutMs: 3 }, 2],
    [path, { responseType: "bytes", authenticated: false }, 2],
    [path, { responseType: "json" }, 2],
    [path + "\n", { responseType: "bytes" }, 2],
  ];
  const all = [];
  for (const [url, options] of cases) {
    all.push(h.request(url, undefined, options), h.request(url, undefined, options));
  }
  await tick();
  assert.equal(
    h.calls.length,
    cases.reduce((sum, [, , count]) => sum + count, 0)
  );
  for (const call of h.calls) call.resolve(photo());
  await Promise.all(all);
});

test("a shared failure reaches every waiting reader, then retry starts a fresh download", async () => {
  const h = await harness();
  const error = Object.assign(new Error("offline"), { status: 503 });
  const rejected = Promise.all(
    [h.read(path), h.read(path)].map(p => assert.rejects(p, { status: 503 }))
  );
  await tick();
  assert.equal(h.calls.length, 1);
  h.calls[0].reject(error);
  await rejected;
  const retry = h.read(path);
  await tick();
  assert.equal(h.calls.length, 2);
  h.calls[1].resolve(photo());
  assert.equal((await retry).uri, uri);
});
