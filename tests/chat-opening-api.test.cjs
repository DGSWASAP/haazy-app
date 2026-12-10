const { test } = require("node:test");
const assert = require("node:assert/strict");
const createLoader = require("./helpers/load-module.cjs");

test("chat opening uses idempotent server routes and verifies context and recipient", async () => {
  const calls = [];
  let response = { id: 7, name: "대화", kind: "DIRECT", members: [{ id: 2 }] };
  const api = createLoader({
    "../api": {
      request: async (...args) => {
        calls.push(args);
        return response;
      },
    },
  })("src/services/api/chat/chatApi.js");
  assert.equal((await api.openDirectChat(2, "token")).id, "7");
  assert.equal(calls[0][0], "/api/chat/rooms/direct");
  assert.match(calls[0][2].json.stringify(calls[0][2].body), /"recipientId":2/);
  response = { ...response, members: [{ id: 3 }] };
  await assert.rejects(api.openDirectChat(2));
  for (const [method, route, kind] of [
    ["openErrandInquiry", "errands", "ERRAND"],
    ["openLostItemInquiry", "lost-items", "LOST_ITEM"],
  ]) {
    response = { ...response, kind, contextId: 15 };
    assert.equal((await api[method](15)).contextId, "15");
    assert.equal(calls.at(-1)[0], `/api/chat/rooms/inquiries/${route}/15`);
    assert.equal(calls.at(-1)[2].body, undefined);
    response = { ...response, contextId: 16 };
    await assert.rejects(api[method](15));
  }
});

test("paged room lookup respects the server cursor and rejects a different page", async () => {
  let response = {
    content: [{ id: 7, name: "대화" }],
    page: 1,
    size: 20,
    totalElements: 21,
    totalPages: 2,
    hasNext: false,
  };
  const calls = [];
  const api = createLoader({
    "../api": {
      request: async (...args) => {
        calls.push(args);
        return response;
      },
    },
  })("src/services/api/chat/chatApi.js");
  assert.equal((await api.fetchConversationPage({ page: 1 })).content[0].id, "7");
  assert.equal(calls[0][0], "/api/chat/rooms/my/page");
  assert.equal(calls[0][2].query.page, 1);
  response = { ...response, page: 0 };
  await assert.rejects(api.fetchConversationPage({ page: 1 }));
});
