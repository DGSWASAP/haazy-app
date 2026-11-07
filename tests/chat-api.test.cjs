const { test } = require("node:test");
const assert = require("node:assert/strict");
const createLoader = require("./helpers/load-module.cjs");

class MockFormData {
  parts = [];
  append(name, value) {
    this.parts.push([name, value]);
  }
}

function harness(token = "signed-in-token", status = 200) {
  const calls = [];
  const clearedSessions = [];
  let payload = [];
  const load = createLoader(
    {
      "../session": {
        getSession: async () =>
          token ? { accessToken: token, refreshToken: null, expiresAt: null, revision: 1 } : null,
        clearSessionIfCurrent: async revision => {
          if (revision === 1) clearedSessions.push(token);
        },
      },
    },
    {
      process: { env: { EXPO_PUBLIC_API_BASE_URL: "https://backend.example.com" } },
      FormData: MockFormData,
      fetch: async (url, options) => {
        calls.push({ url, options });
        return {
          ok: status >= 200 && status < 300,
          status,
          json: async () => payload,
          text: async () => JSON.stringify(payload),
        };
      },
    }
  );
  return {
    api: load("src/services/api/chat/chatApi.js"),
    calls,
    clearedSessions,
    reply: value => {
      payload = value;
    },
  };
}

test("chat list, message loading and text sending use the saved Bearer token", async () => {
  const h = harness();
  await h.api.fetchConversations();
  await h.api.fetchChatMessages({ conversationId: "room/1" });
  h.reply({ id: "message-1", text: "hello", from: "user" });
  await h.api.createChatMessage({
    conversationId: "room/1",
    message: { text: "hello", createdAt: "2026-10-27T00:00:00Z" },
  });
  assert.equal(h.calls.length, 3);
  for (const call of h.calls)
    assert.equal(call.options.headers.Authorization, "Bearer signed-in-token");
  assert.equal(h.calls[1].url, "https://backend.example.com/conversations/room%2F1/messages");
  assert.equal(h.calls[2].options.headers["Content-Type"], "application/json");
  assert.deepEqual(JSON.parse(h.calls[2].options.body), {
    text: "hello",
    createdAt: "2026-10-27T00:00:00Z",
  });
});

test("photo messages keep the multipart body and let the runtime set its boundary", async () => {
  const h = harness();
  h.reply({ id: "photo-1", from: "user" });
  await h.api.createChatMessage({
    conversationId: "room-1",
    message: {
      text: "photo",
      createdAt: "2026-10-27T00:00:00Z",
      attachment: { uri: "file:///photo.jpg", name: "photo.jpg", mimeType: "image/jpeg" },
    },
  });
  const { options } = h.calls[0];
  assert.equal(options.headers.Authorization, "Bearer signed-in-token");
  assert.equal(options.headers["Content-Type"], undefined);
  assert.ok(options.body instanceof MockFormData);
  assert.deepEqual(JSON.parse(JSON.stringify(options.body.parts)), [
    ["text", "photo"],
    ["createdAt", "2026-10-27T00:00:00Z"],
    ["image", { uri: "file:///photo.jpg", name: "photo.jpg", type: "image/jpeg" }],
  ]);
});

test("chat requests without a session stop before contacting the server", async () => {
  const h = harness(null);
  await assert.rejects(h.api.fetchConversations(), error => error.status === 401);
  assert.equal(h.calls.length, 0);
});

test("a chat 401 clears only the session used by that request", async () => {
  const h = harness("signed-in-token", 401);
  h.reply({ message: "인증이 필요한 요청입니다." });
  await assert.rejects(h.api.fetchConversations(), error => error.status === 401);
  assert.deepEqual(h.clearedSessions, ["signed-in-token"]);
});
