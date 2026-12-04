const { test } = require("node:test");
const assert = require("node:assert/strict");
const createLoader = require("./helpers/load-module.cjs");
const file = new Blob(["photo"], { type: "image/png" });
const image = { uri: "blob:photo", file };
const good = { title: "제목", content: "본문" };
async function harness() {
  const calls = [];
  let reply = good,
    status = 200;
  const load = createLoader(
    {},
    {
      FormData,
      process: { env: { EXPO_PUBLIC_API_BASE_URL: "https://fixture.invalid" } },
      fetch: async (url, options) => {
        calls.push({ url, ...options });
        return { ok: status === 200, status, text: async () => JSON.stringify(reply) };
      },
    }
  );
  const session = load("src/services/session.js");
  await session.saveSession({ accessToken: "fixture-token" });
  return {
    api: load("src/services/api/ai/postDraftApi.js"),
    session,
    calls,
    reply: (value, code = 200) => {
      reply = value;
      status = code;
    },
  };
}
test("AI multipart uses bearer and browser boundary with deployed query parameters for all types", async () => {
  const h = await harness();
  for (const type of ["COMMUNITY", "LOST", "FOUND", "ERRAND"]) {
    const draft = await h.api.generatePostDraft(image, type, "추가 설명", "fixture-token");
    assert.equal(draft.title, good.title);
    const call = h.calls.at(-1);
    assert.equal(call.method, "POST");
    assert.equal(call.headers.Authorization, "Bearer fixture-token");
    assert.equal(call.headers["Content-Type"], undefined);
    assert.ok(call.body instanceof FormData);
    assert.equal(call.body.get("image").type, "image/png");
    assert.equal(new URL(call.url).pathname, "/api/ai/post-drafts");
    assert.equal(new URL(call.url).searchParams.get("postType"), type);
    assert.equal(new URL(call.url).searchParams.get("context"), "추가 설명");
  }
});
test("invalid image, type, context, and absent session cannot upload", async () => {
  const h = await harness();
  for (const invalid of [
    null,
    { uri: "x", mimeType: "image/heic", fileSize: 1 },
    { uri: "x", file: new Blob([], { type: "image/png" }) },
    { uri: "x", file: new Blob([new Uint8Array(5 * 1024 * 1024 + 1)], { type: "image/png" }) },
  ])
    await assert.rejects(() => h.api.generatePostDraft(invalid, "COMMUNITY", "", "fixture-token"));
  await assert.rejects(() => h.api.generatePostDraft(image, "OTHER", "", "fixture-token"));
  await assert.rejects(() =>
    h.api.generatePostDraft(image, "LOST", "x".repeat(1001), "fixture-token")
  );
  await h.session.clearSession();
  await assert.rejects(
    () => h.api.generatePostDraft(image, "LOST", "", "fixture-token"),
    e => e.status === 401
  );
  assert.equal(h.calls.length, 0);
});
test("malformed AI output and documented service errors remain failures", async () => {
  const h = await harness();
  for (const invalid of [
    null,
    {},
    { title: " ", content: "body" },
    { title: "x".repeat(101), content: "body" },
    { title: "title", content: "x".repeat(2001) },
  ]) {
    h.reply(invalid);
    await assert.rejects(() => h.api.generatePostDraft(image, "LOST", "", "fixture-token"));
  }
  for (const status of [413, 429, 503, 504]) {
    h.reply({}, status);
    await assert.rejects(
      () => h.api.generatePostDraft(image, "LOST", "", "fixture-token"),
      e => e.status === status && Boolean(h.api.draftErrorMessage(e))
    );
  }
});

test("native multipart passes a readable Expo file, with a separate AI timeout", async () => {
  const bodies = [],
    waits = [],
    calls = [];
  class NativeFormData {
    append(key, value) {
      bodies.push({ key, value });
    }
  }
  const photoBytes = Uint8Array.of(255, 216, 255);
  class PickerFile {
    constructor(uri) {
      this.uri = uri;
      this.name = "photo.jpg";
      this.type = "image/jpeg";
    }
    async bytes() {
      return photoBytes;
    }
  }
  const load = createLoader(
    { "react-native": { Platform: { OS: "ios" } }, "expo-file-system": { File: PickerFile } },
    {
      FormData: NativeFormData,
      process: { env: { EXPO_PUBLIC_API_BASE_URL: "https://fixture.invalid" } },
      setTimeout: (callback, ms) => {
        waits.push(ms);
        return setTimeout(callback, ms);
      },
      fetch: async (url, options) => {
        calls.push(options);
        if (options.body instanceof NativeFormData) {
          const part = bodies.at(-1).value;
          assert.equal(typeof part.bytes, "function", "Expo fetch needs a readable file part");
          assert.deepEqual(await part.bytes(), photoBytes);
        }
        return { ok: true, status: 200, text: async () => JSON.stringify(good) };
      },
    }
  );
  await load("src/services/session.js").saveSession({ accessToken: "native-token" });
  await load("src/services/api/ai/postDraftApi.js").generatePostDraft(
    { uri: "file:///photo.jpg", mimeType: "image/jpeg", fileSize: 123 },
    "FOUND",
    "",
    "native-token"
  );
  await load("src/services/api/api.js").request("/api/users/me", "native-token");
  assert.equal(bodies[0].key, "image");
  assert.equal(bodies[0].value.uri, "file:///photo.jpg");
  assert.equal(bodies[0].value.type, "image/jpeg");
  assert.equal(bodies[0].value.name, "photo.jpg");
  assert.equal(typeof bodies[0].value.bytes, "function");
  assert.equal(calls[0].headers["Content-Type"], undefined);
  assert.deepEqual(waits, [65000, 10000]);
});

test("cancellation reaches fetch and a changed session rejects the late AI response", async () => {
  let release, sentSignal;
  const load = createLoader(
    {},
    {
      FormData,
      process: { env: { EXPO_PUBLIC_API_BASE_URL: "https://fixture.invalid" } },
      fetch: (url, options) => {
        sentSignal = options.signal;
        return new Promise(resolve => {
          release = () =>
            resolve({ ok: true, status: 200, text: async () => JSON.stringify(good) });
        });
      },
    }
  );
  const session = load("src/services/session.js");
  await session.saveSession({ accessToken: "first" });
  const controller = new AbortController();
  const flight = load("src/services/api/ai/postDraftApi.js").generatePostDraft(
    image,
    "COMMUNITY",
    "",
    "first",
    controller.signal
  );
  while (!release) await new Promise(resolve => setImmediate(resolve));
  controller.abort();
  assert.equal(sentSignal.aborted, true);
  await session.saveSession({ accessToken: "second" });
  release();
  await assert.rejects(flight, error => error.code === "SESSION_CHANGED");
});
