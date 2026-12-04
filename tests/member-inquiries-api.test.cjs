const { test } = require("node:test");
const assert = require("node:assert/strict");
const createLoader = require("./helpers/load-module.cjs");
const requestId = "00000000-0000-4000-8000-000000000001";
const item = { id: 1, title: "문의", content: "내용", status: "OPEN", answer: null };

test("inquiries validate before submitting and preserve the retry key and server receipt", async () => {
  const calls = [];
  let reply = item;
  const api = createLoader({
    "../api": {
      request: async (...args) => {
        calls.push(args);
        return reply;
      },
    },
  })("src/services/api/settings/memberApi.js");
  assert.equal(
    (await api.createInquiry({ requestId, title: " 문의 ", content: " 내용 " }, "token")).id,
    1
  );
  assert.equal(calls[0][0], "/api/users/me/inquiries");
  assert.deepEqual(JSON.parse(JSON.stringify(calls[0][2].body)), {
    requestId,
    title: "문의",
    content: "내용",
  });
  await assert.rejects(api.createInquiry({ requestId, title: " ", content: "내용" }));
  await assert.rejects(api.createInquiry({ requestId: "bad", title: "문의", content: "내용" }));
  assert.equal(calls.length, 1);
  reply = { content: [item], page: 1, size: 20, totalPages: 2, totalElements: 21 };
  assert.equal((await api.listMyInquiries({ page: 1 }, "token")).content.length, 1);
  reply = { ...reply, page: 0 };
  await assert.rejects(api.listMyInquiries({ page: 1 }));
  reply = { ...item, id: 2 };
  await assert.rejects(api.getMyInquiry(1));
});
