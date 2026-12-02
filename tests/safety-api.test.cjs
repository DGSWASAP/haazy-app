const { test } = require("node:test");
const assert = require("node:assert/strict");
const createLoader = require("./helpers/load-module.cjs");

test("reporting preserves 64-bit message IDs, validates input and verifies the receipt", async () => {
  const calls = [];
  let reply = {
    id: 7,
    targetType: "CHAT_MESSAGE",
    targetId: "9007199254740993",
    reason: "스팸",
    status: "PENDING",
  };
  const api = createLoader({
    "../api": {
      request: async (...args) => {
        calls.push(args);
        return reply;
      },
    },
  })("src/services/api/settings/safetyApi.js");
  const draft = {
    requestId: "00000000-0000-4000-8000-000000000001",
    targetType: "CHAT_MESSAGE",
    targetId: "9007199254740993",
    reason: " 스팸 ",
  };
  const result = await api.createReport(draft, "token");
  assert.equal(result.targetId, "9007199254740993");
  assert.match(calls[0][2].json.stringify(calls[0][2].body), /"targetId":9007199254740993/);
  await assert.rejects(api.createReport({ ...draft, targetId: Number(draft.targetId) }));
  await assert.rejects(api.createReport({ ...draft, reason: " " }));
  assert.equal(calls.length, 1);
  reply = { ...reply, targetId: 2 };
  await assert.rejects(api.createReport(draft));
});

test("block mutations and paged history never accept another target or page", async () => {
  let reply = { userId: 2, nickname: "상대", avatarId: "default" };
  const calls = [];
  const api = createLoader({
    "../api": {
      request: async (...args) => {
        calls.push(args);
        return reply;
      },
    },
  })("src/services/api/settings/safetyApi.js");
  assert.equal((await api.blockUser(2)).userId, "2");
  assert.equal(calls[0][2].method, "PUT");
  await assert.rejects(api.blockUser(3));
  reply = { content: [reply], page: 0, size: 20, totalElements: 1, totalPages: 1, hasNext: false };
  assert.equal((await api.listBlockedUsers()).content[0].nickname, "상대");
  await assert.rejects(api.listBlockedUsers({ page: 1 }));
  await api.unblockUser(2);
  assert.equal(calls.at(-1)[2].method, "DELETE");
});
