const { test } = require("node:test");
const assert = require("node:assert/strict");
const createLoader = require("./helpers/load-module.cjs");
const contract = require("./fixtures/contracts/chat.openapi.json");

function harness(token = "signed-in-token", status = 200, env = {}) {
  const calls = [];
  const clearedSessions = [];
  let payload = [];
  const load = createLoader(
    {
      "../session": {
        getSession: async () =>
          token
            ? {
                accessToken: token,
                refreshToken: null,
                expiresAt: null,
                revision: 1,
                identityRevision: 1,
              }
            : null,
        clearSessionIfCurrent: async revision => {
          if (revision === 1) clearedSessions.push(token);
        },
      },
    },
    {
      process: { env: { EXPO_PUBLIC_API_BASE_URL: "https://backend.example.com", ...env } },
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

const room = {
  id: 15,
  name: "문의방",
  participants: ["opaque-a", "opaque-b"],
  createdAt: "2026-11-07T00:00:00Z",
};
const message = {
  id: 42,
  chatRoomId: 15,
  username: "opaque-a",
  content: "안녕하세요",
  createdAt: "2026-11-07T00:01:00Z",
};

test("all_five_published_chat_REST_operations_use_actual_paths_and_fields", async () => {
  const h = harness();
  h.reply([room]);
  const rooms = await h.api.fetchConversations();
  assert.equal(rooms[0].id, "15");
  assert.equal(rooms[0].name, "문의방");
  assert.equal(rooms[0].avatar, null);
  assert.equal(rooms[0].unread, null);
  h.reply(room);
  await h.api.getChatRoom(15);
  await h.api.createChatRoom({ name: "문의방", participants: ["opaque-a", "opaque-b"] });
  await h.api.addChatParticipant(15, { username: "opaque-c" });
  h.reply([message]);
  const messages = await h.api.fetchChatMessages({ conversationId: "15" });
  assert.equal(messages[0].text, "안녕하세요");
  assert.equal(messages[0].id, "42");
  assert.equal(messages[0].senderUsername, "opaque-a");
  assert.equal(messages[0].from, "unknown");
  assert.equal(messages[0].readAt, null);
  const operations = h.calls.map(
    ({ url, options }) => `${options.method} ${new URL(url).pathname}`
  );
  assert.deepEqual(operations, [
    "GET /api/chat/rooms/my",
    "GET /api/chat/rooms/15",
    "POST /api/chat/rooms",
    "POST /api/chat/rooms/15/participants",
    "GET /api/chat/rooms/15/messages",
  ]);
  const expected = Object.entries(contract.paths).flatMap(([path, methods]) =>
    Object.keys(methods).map(
      method => `${method.toUpperCase()} ${path.replace("{chatRoomId}", "15")}`
    )
  );
  assert.deepEqual([...operations].sort(), expected.sort());
  for (const call of h.calls)
    assert.equal(call.options.headers.Authorization, "Bearer signed-in-token");
  assert.deepEqual(JSON.parse(h.calls[2].options.body), {
    name: "문의방",
    participants: ["opaque-a", "opaque-b"],
  });
  assert.deepEqual(JSON.parse(h.calls[3].options.body), { username: "opaque-c" });
});

test("unconfirmed_send_protocol_never_posts_to_guessed_message_path", async () => {
  const h = harness();
  await assert.rejects(
    () => h.api.createChatMessage({ conversationId: "15", message: { text: "hello" } }),
    /준비 중/
  );
  assert.equal(h.calls.length, 0);
});

test("chat_malformed_or_cross_room_messages_are_not_silently_mapped", async () => {
  const h = harness();
  h.reply({});
  await assert.rejects(() => h.api.fetchConversations());
  h.reply([{ ...message, chatRoomId: 99 }]);
  await assert.rejects(() => h.api.fetchChatMessages({ conversationId: "15" }));
  h.reply([{ ...message, id: undefined }]);
  await assert.rejects(() => h.api.fetchChatMessages({ conversationId: "15" }));
  const before = h.calls.length;
  await assert.rejects(() => h.api.fetchChatMessages({ conversationId: "room/1" }));
  assert.equal(h.calls.length, before);
});

test("legacy_mock_flag_never_invents_rooms_and_invalid_members_stop_before_request", async () => {
  const h = harness("token", 200, { EXPO_PUBLIC_USE_MOCK_API: "true" });
  h.reply([]);
  assert.equal((await h.api.fetchConversations()).length, 0);
  assert.equal(h.calls.length, 1);
  await assert.rejects(() => h.api.createChatRoom({ name: "방", participants: ["a", "a"] }));
  await assert.rejects(() => h.api.createChatRoom({ name: "가".repeat(101) }));
  await assert.rejects(() => h.api.getChatRoom(Number.MAX_SAFE_INTEGER + 1));
  assert.equal(h.calls.length, 1);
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

test("chat_management_rejects_blank_fields_and_cross_room_invitation_responses", async () => {
  const h = harness();
  await assert.rejects(() =>
    h.api.createChatRoom({ name: "   ", participants: ["friend@dgsw.hs.kr"] })
  );
  await assert.rejects(() => h.api.addChatParticipant(15, { username: " " }));
  await assert.rejects(() => h.api.addChatParticipant(15, { username: "a".repeat(255) }));
  assert.equal(h.calls.length, 0);
  h.reply({ ...room, id: 16 });
  await assert.rejects(
    () => h.api.addChatParticipant(15, { username: "friend@dgsw.hs.kr" }),
    /다른 채팅방/
  );
});

test("chat_management_mutations_forward_abort_signals", async () => {
  const h = harness();
  h.reply(room);
  const controller = new AbortController();
  controller.abort();
  await h.api.createChatRoom(
    { name: "과제 모임", participants: ["friend@dgsw.hs.kr"] },
    undefined,
    controller.signal
  );
  await h.api.addChatParticipant(
    15,
    { username: "second@dgsw.hs.kr" },
    undefined,
    controller.signal
  );
  controller.abort();
  assert.ok(h.calls.every(call => call.options.signal.aborted));
});
