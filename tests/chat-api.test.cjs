const { test } = require("node:test");
const assert = require("node:assert/strict");
const createLoader = require("./helpers/load-module.cjs");
const contract = require("./fixtures/contracts/chat.openapi.json");
const swagger = require("./fixtures/openapi.json");

function harness(token = "signed-in-token", status = 200, env = {}) {
  const calls = [];
  const clearedSessions = [];
  let payload = "[]";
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
          text: async () => payload,
        };
      },
    }
  );
  return {
    api: load("src/services/api/chat/chatApi.js"),
    calls,
    clearedSessions,
    reply: value => {
      payload = JSON.stringify(value);
    },
    replyRaw: value => {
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

test("text_send_uses_the_documented_path_and_client_supplied_retry_id", async () => {
  const h = harness();
  const requestId = "83ced5c2-1136-4638-9e07-fc72d3efc89f";
  const args = { conversationId: "15", content: message.content, requestId };
  h.reply({ ...message, requestId, senderId: 8, senderNickname: "하이지" });
  const sent = await h.api.createChatMessage(args);
  await h.api.createChatMessage(args);
  assert.equal(sent.id, "42");
  assert.equal(sent.senderId, "8");
  assert.equal(sent.senderNickname, "하이지");
  for (const { url, options } of h.calls) {
    assert.equal(new URL(url).pathname, "/api/chat/rooms/15/messages");
    assert.equal(options.method, "POST");
    assert.equal(options.headers.Authorization, "Bearer signed-in-token");
    assert.deepEqual(JSON.parse(options.body), { content: message.content, requestId });
  }
  await assert.rejects(() => h.api.createChatMessage({ ...args, content: " " }));
  await assert.rejects(() => h.api.createChatMessage({ ...args, content: "a".repeat(1001) }));
  await assert.rejects(() => h.api.createChatMessage({ ...args, requestId: "invalid" }));
  assert.equal(h.calls.length, 2);
});

test("pasted chat text and UUIDs match the backend receipt and keep the same retry body", async () => {
  const h = harness();
  const requestId = "83ced5c2-1136-4638-9e07-fc72d3efc89f";
  const content = "첫 줄\n둘째 줄\t끝";
  const args = {
    conversationId: "15",
    content: " \t첫 줄\r\n둘째\u0000 줄\t끝\v",
    requestId: requestId.toUpperCase(),
  };
  h.reply({ ...message, content, requestId });
  assert.equal((await h.api.createChatMessage(args)).text, content);
  assert.equal((await h.api.createChatMessage(args)).id, "42");
  assert.deepEqual(
    h.calls.map(call => JSON.parse(call.options.body)),
    [
      { content, requestId },
      { content, requestId },
    ]
  );
  h.reply({ ...message, content: "다른 본문", requestId });
  await assert.rejects(h.api.createChatMessage(args), /응답을 확인하지 못했습니다/);
});

test("photo lookup uses the documented IDs and rejects an unrelated message", async () => {
  const h = harness();
  const photo = { ...message, kind: "PHOTO", revision: 1, photo: { deletedAt: "2026-11-07" } };
  const controller = new AbortController();
  h.reply([photo]);
  const [latest] = await h.api.lookupChatMessages("15", ["42"], controller.signal);
  const url = new URL(h.calls[0].url);
  assert.ok(swagger.paths["/api/chat/rooms/{id}/messages/lookup"].get);
  assert.equal(url.pathname, "/api/chat/rooms/15/messages/lookup");
  assert.equal(url.searchParams.get("ids"), "42");
  assert.equal(h.calls[0].options.headers.Authorization, "Bearer signed-in-token");
  assert.equal(latest.kind, "PHOTO");
  assert.equal(latest.text, "삭제된 사진");
  h.reply([{ ...photo, id: 43 }]);
  await assert.rejects(() => h.api.lookupChatMessages("15", ["42"]), /다른 메시지/);
});

test("recent and previous history use the documented bounded query with exact IDs", async () => {
  const params = swagger.paths["/api/chat/rooms/{chatRoomId}/messages"].get.parameters;
  for (const name of ["limit", "beforeId"]) assert.ok(params.some(p => p.name === name));
  const h = harness();
  const args = { conversationId: "15", signal: new AbortController().signal };
  h.reply(Array.from({ length: 100 }, (_, i) => ({ ...message, id: i + 1 })));
  const page = await h.api.fetchChatHistoryPage(args);
  assert.equal(page.length, 100);
  assert.equal(page[99].id, "100");
  assert.equal(h.calls[0].options.headers.Authorization, "Bearer signed-in-token");
  const url = new URL(h.calls[0].url);
  assert.equal(url.pathname, "/api/chat/rooms/15/messages");
  assert.equal(url.search, "?limit=100");
  const beforeId = "9223372036854775807";
  h.replyRaw('[{"id":9223372036854775806,"chatRoomId":15,"content":"이전 메시지"}]');
  const previous = await h.api.fetchChatHistoryPage({ ...args, beforeId });
  assert.equal(previous[0].id, "9223372036854775806");
  assert.equal(new URL(h.calls[1].url).searchParams.get("beforeId"), beforeId);
  h.reply([]);
  assert.equal((await h.api.fetchChatHistoryPage({ ...args, beforeId: "1" })).length, 0);
  for (const value of ["0", "11/12", "-1", "9223372036854775808"])
    await assert.rejects(h.api.fetchChatHistoryPage({ ...args, beforeId: value }));
  assert.equal(h.calls.length, 3);
});

test("history rejects wrong rooms, order, duplicates, oversized and out-of-range pages", async () => {
  const h = harness();
  for (const rows of [
    { content: [message] },
    [{ ...message, chatRoomId: 16 }],
    [message, message],
    [message, { ...message, id: 41 }],
    [{ ...message, id: 222 }],
    [{ ...message, id: 223 }],
    Array.from({ length: 101 }, (_, i) => ({ ...message, id: i + 1 })),
  ]) {
    h.reply(rows);
    await assert.rejects(h.api.fetchChatHistoryPage({ conversationId: "15", beforeId: "222" }));
  }
});

test("message_sync_checks_progress_and_read_sends_an_integer_position", async () => {
  const h = harness();
  const args = { conversationId: "15", afterId: "41" };
  h.reply({ content: [message], nextCursor: 42, hasMore: true });
  const page = await h.api.syncChatMessages(args);
  assert.equal(page.messages[0].id, "42");
  assert.equal(page.nextCursor, "42");
  assert.equal(page.hasMore, true);
  assert.equal(new URL(h.calls[0].url).pathname, "/api/chat/rooms/15/messages/sync");
  assert.equal(new URL(h.calls[0].url).searchParams.get("afterId"), "41");
  h.reply({ content: [], nextCursor: 41, hasMore: true });
  await assert.rejects(() => h.api.syncChatMessages(args), /동기화 위치/);
  h.reply(null);
  await h.api.markChatRead("15", "42");
  assert.equal(new URL(h.calls[2].url).pathname, "/api/chat/rooms/15/read");
  assert.equal(h.calls[2].options.method, "PUT");
  assert.deepEqual(JSON.parse(h.calls[2].options.body), { lastReadMessageId: 42 });
});

test("chat sync and read preserve the exact wire value of a signed 64-bit message ID", async () => {
  const h = harness();
  const latestId = "9223372036854775807";
  const latest = JSON.stringify({ ...message, id: undefined });
  h.replyRaw(
    `{"content":[{"id":${latestId},${latest.slice(1)}],"nextCursor":${latestId},"hasMore":false}`
  );
  const page = await h.api.syncChatMessages({ conversationId: "15", afterId: "42" });
  assert.equal(page.messages[0].id, latestId);
  assert.equal(page.nextCursor, latestId);

  h.replyRaw(`{"lastReadMessageId":${latestId}}`);
  await h.api.markChatRead("15", page.nextCursor);
  assert.equal(h.calls[1].options.headers["Content-Type"], "application/json");
  assert.equal(h.calls[1].options.body, `{"lastReadMessageId":${latestId}}`);

  await assert.rejects(() => h.api.markChatRead("15", "9223372036854775808"));
  assert.equal(h.calls.length, 2);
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

test("name search, room creation, and invitation decisions use selected member IDs on the wire", async () => {
  const h = harness();
  h.replyRaw('[{"id":9007199254740993,"nickname":"바다","avatarId":"default"}]');
  const [person] = await h.api.searchChatCandidates(" 바다 ");
  assert.equal(person.id, "9007199254740993");
  assert.equal(new URL(h.calls[0].url).pathname, "/api/chat/rooms/candidates");
  assert.equal(new URL(h.calls[0].url).searchParams.get("name"), "바다");

  h.reply({ ...room, canInvite: true });
  assert.equal(
    (await h.api.createChatRoomByIds({ name: "스터디", participantIds: [person.id] })).canInvite,
    true
  );
  assert.equal(h.calls[1].options.body, '{"name":"스터디","participantIds":[9007199254740993]}');

  h.reply({ id: 12, roomId: 15, status: "PENDING" });
  await h.api.inviteChatParticipant(15, person.id);
  assert.equal(new URL(h.calls[2].url).pathname, "/api/chat/rooms/15/invitations");
  assert.equal(h.calls[2].options.body, '{"recipientId":9007199254740993}');

  h.reply({ id: 12, roomId: 15, status: "ACCEPTED" });
  const receipt = await h.api.decideChatInvitation(12, "ACCEPTED");
  assert.equal(receipt.roomId, "15");
  assert.equal(new URL(h.calls[3].url).pathname, "/api/chat/invitations/12/decision");
  assert.equal(h.calls[3].options.method, "PUT");
  assert.equal(h.calls[3].options.body, '{"status":"ACCEPTED"}');
});

test("chat management mutations skip the network when already cancelled", async () => {
  const h = harness();
  h.reply(room);
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(
    h.api.createChatRoom(
      { name: "과제 모임", participants: ["friend@dgsw.hs.kr"] },
      undefined,
      controller.signal
    ),
    { name: "AbortError" }
  );
  await assert.rejects(
    h.api.addChatParticipant(15, { username: "second@dgsw.hs.kr" }, undefined, controller.signal),
    { name: "AbortError" }
  );
  assert.equal(h.calls.length, 0);
});

test("pending invites and leaving the room use the member endpoints", async () => {
  const h = harness();
  const roomId = "9007199254740993";
  h.reply([{ id: 21, nickname: "친구" }]);
  assert.deepEqual(
    (await h.api.listPendingChatInvites(roomId)).map(x => x.id),
    ["21"]
  );
  assert.equal(new URL(h.calls[0].url).pathname, `/api/chat/rooms/${roomId}/invitations`);
  h.reply(null, 204);
  await h.api.leaveChatRoom(roomId);
  assert.equal(new URL(h.calls[1].url).pathname, `/api/chat/rooms/${roomId}/participants/me`);
  assert.equal(h.calls[1].options.method, "DELETE");
});
